import * as THREE from "three";
import type { App, IScreen } from "./App";
import type { SongIndexEntry, SongIndexPart } from "../shared/SongIndex";
import type { ISongSource } from "../shared/SongSource";
import { PART_LABEL, resolveDefaultPart } from "../shared/InstrumentSelect";
import { difficultyOptionLabel, difficultyPercentLabel, nearestRankForPercentage } from "../shared/DifficultyDisplay";
import { loadSettings, saveSettings } from "../shared/Settings";
import { Dropdown } from "./Dropdown";
import { ActiveSceneScreen } from "./ActiveSceneScreen";
import { SetupScreen, hasSetup, songPlayHitVisuals } from "./SetupScreen";

function esc(s: string): string {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export class PreSceneScreen implements IScreen {
    private app: App;
    private texture: THREE.Texture;
    private source: ISongSource;
    private entry: SongIndexEntry;
    private selectedPart: SongIndexPart;
    private selectedDifficulty: number | null = null;
    private container: HTMLElement | null = null;
    private instrumentDropdown: Dropdown | null = null;
    private difficultyDropdown: Dropdown | null = null;

    // part and difficulty restore the selection when Setup sends the user back.
    constructor(
        app: App, texture: THREE.Texture, source: ISongSource, entry: SongIndexEntry,
        part?: SongIndexPart, difficulty: number | null = null,
    ) {
        this.app = app;
        this.texture = texture;
        this.source = source;
        this.entry = entry;
        this.selectedPart = part ?? resolveDefaultPart(entry, loadSettings().lastInstrumentType) ?? entry.parts[0];
        this.selectedDifficulty = difficulty;
    }

    // Committed on actually starting to play, not on mere part-button selection — shared with
    // XR's XRPreScene.ts so the two platforms' "last used instrument" default stay in sync.
    private commitInstrument(): void {
        const s = loadSettings();
        s.lastInstrumentType = this.selectedPart.type;
        saveSettings(s);
    }

    async mount(container: HTMLElement): Promise<void> {
        this.container = container;
        const playableParts = this.entry.parts.filter(p => p.type !== 'Vocals');

        container.innerHTML = `
            <div class="pre-screen">
                <button class="btn btn-dark pre-back" id="pre-back" type="button">
                    <svg width="14" height="14" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M13.0908 14.3334C12.972 14.3334 12.9125 14.1898 12.9965 14.1058L17.7021 9.40022C17.9625 9.13987 17.9625 8.71776 17.7021 8.45741L16.2879 7.04319C16.0275 6.78284 15.6054 6.78284 15.3451 7.04319L6.8598 15.5285C6.59945 15.7888 6.59945 16.2109 6.8598 16.4713L8.27401 17.8855L8.27536 17.8868L15.3453 24.9568C15.6057 25.2172 16.0278 25.2172 16.2881 24.9568L17.7024 23.5426C17.9627 23.2822 17.9627 22.8601 17.7024 22.5998L12.9969 17.8944C12.9129 17.8104 12.9724 17.6668 13.0912 17.6668L26 17.6668C26.3682 17.6668 26.6667 17.3683 26.6667 17.0001V15.0001C26.6667 14.6319 26.3682 14.3334 26 14.3334L13.0908 14.3334Z" fill="currentColor"/></svg>
                    <span>Library</span>
                </button>
                <div class="pre-content">
                    <div class="pre-header">
                        <div class="pre-art" id="pre-art">
                            <div class="pre-art-placeholder"></div>
                        </div>
                        <div class="pre-header-text">
                            <div class="pre-song-name">${esc(this.entry.songName)}</div>
                            <div class="pre-artist-name">${esc(this.entry.artistName)}</div>
                        </div>
                    </div>

                    <div class="dropdown-row">
                        <div class="dropdown-row-item" id="pre-instrument-slot"></div>
                        <div class="dropdown-row-item" id="pre-difficulty-slot"></div>
                    </div>

                    <div class="pre-action-row">
                        <button class="btn btn-dark btn-lg pre-setup-btn${hasSetup(this.selectedPart) ? '' : ' hidden'}"
                            id="pre-setup" type="button">
                            <img src="${import.meta.env.BASE_URL}setup-icon.svg" alt="" width="16" height="16">
                            <span>Setup</span>
                        </button>
                        <button class="btn btn-light btn-lg pre-play-btn" id="pre-play">&#9654; Play</button>
                    </div>
                </div>
            </div>`;

        // Back to library
        container.querySelector('#pre-back')!.addEventListener('click', () => {
            import('./SongLibraryScreen').then(({ SongLibraryScreen }) => {
                this.app.navigate(new SongLibraryScreen(this.app, this.texture));
            });
        });

        // Instrument dropdown — hidden entirely (no dropdown, no label) when there's only one
        // playable part, same gating as XR's XRPreScene. The slot itself (not just the dropdown)
        // has to collapse too — otherwise it keeps claiming half the row's width via
        // .dropdown-row-item's flex:1 1 0, leaving Difficulty pinned to one side instead of
        // centered when it's the only dropdown showing.
        const instrumentSlot = container.querySelector<HTMLElement>('#pre-instrument-slot')!;
        if (playableParts.length > 1) {
            this.instrumentDropdown = new Dropdown(instrumentSlot, '', (value) => {
                const part = playableParts.find(p => p.name === value);
                if (!part) return;
                this.selectInstrument(part);
                this.refreshInstrumentDropdown(playableParts);
                this.refreshDifficultyDropdown();
                container.querySelector('#pre-setup')?.classList.toggle('hidden', !hasSetup(part));
            });
            this.instrumentDropdown.root.classList.add('dropdown-fill');
            this.refreshInstrumentDropdown(playableParts);
        } else {
            instrumentSlot.style.display = 'none';
        }

        // Difficulty dropdown — hidden entirely when the selected part has no AvailableDifficulties
        // (e.g. Keys). Built once, visibility re-derived per selection via refreshDifficultyDropdown.
        const difficultySlot = container.querySelector<HTMLElement>('#pre-difficulty-slot')!;
        this.difficultyDropdown = new Dropdown(difficultySlot, '', (value) => {
            this.selectedDifficulty = Number(value);
            this.refreshDifficultyDropdown();
        });
        this.difficultyDropdown.root.classList.add('dropdown-fill');
        this.refreshDifficultyDropdown();

        // Setup button — Input choice, mic checks and Tune
        container.querySelector('#pre-setup')!.addEventListener('click', () => {
            this.commitInstrument();
            this.app.navigate(new SetupScreen(
                this.app, this.texture, this.source, this.entry, this.selectedPart, this.selectedDifficulty,
            ));
        });

        // Play — never asks. Hit visuals only when the saved Input is ready, otherwise unscored.
        container.querySelector('#pre-play')!.addEventListener('click', async () => {
            this.commitInstrument();
            const hitVisuals = await songPlayHitVisuals(this.selectedPart.type);
            if (!this.container) return;
            this.app.navigate(new ActiveSceneScreen(
                this.app, this.texture, this.source, this.entry, this.selectedPart, this.selectedDifficulty, hitVisuals,
            ));
        });

        // Album art
        const artUrl = this.source.getAlbumArtUrl(this.entry);
        if (artUrl && this.container) {
            const artEl = this.container.querySelector('#pre-art');
            if (artEl) artEl.innerHTML = `<img src="${artUrl}" alt="" onerror="this.style.display='none'" />`;
        }
    }

    unmount(): void {
        this.instrumentDropdown?.destroy();
        this.difficultyDropdown?.destroy();
        this.instrumentDropdown = null;
        this.difficultyDropdown = null;
        if (this.container) this.container.innerHTML = '';
        this.container = null;
    }

    // Switching Instrument retargets Difficulty to the option in the new part's list whose
    // percentage is closest to the old selection's, rather than resetting to 100% — same logic
    // as XR's XRPreScene._selectInstrument().
    private selectInstrument(part: SongIndexPart): void {
        const oldDifficulties = this.selectedPart.availableDifficulties;
        const newDifficulties = part.availableDifficulties;

        if (oldDifficulties?.length && this.selectedDifficulty != null && newDifficulties?.length) {
            const oldSorted = [...oldDifficulties].sort((a, b) => a - b);
            const newSorted = [...newDifficulties].sort((a, b) => a - b);
            const oldRank = oldSorted.indexOf(this.selectedDifficulty) + 1;
            const newRank = nearestRankForPercentage(oldRank, oldSorted.length, newSorted.length);
            this.selectedDifficulty = newSorted[newRank - 1];
        } else {
            this.selectedDifficulty = null;
        }

        this.selectedPart = part;
    }

    private refreshInstrumentDropdown(playableParts: SongIndexPart[]): void {
        if (!this.instrumentDropdown) return;
        const label = (p: SongIndexPart) => PART_LABEL[p.type] ?? p.type;
        this.instrumentDropdown.setTriggerLabel(`Instrument: ${label(this.selectedPart)}`);
        this.instrumentDropdown.setOptions(playableParts.map(p => ({
            label: label(p),
            value: p.name,
            selected: p.name === this.selectedPart.name,
        })));
    }

    private refreshDifficultyDropdown(): void {
        if (!this.difficultyDropdown) return;
        // The slot (not just the dropdown) has to collapse when hidden too — same reasoning as
        // instrumentSlot in mount(): otherwise it keeps claiming half the row via
        // .dropdown-row-item's flex:1 1 0, leaving Instrument pinned to one side instead of
        // centered when it ends up the only dropdown showing.
        const slot = this.container?.querySelector<HTMLElement>('#pre-difficulty-slot');

        const available = this.selectedPart.availableDifficulties ?? [];
        if (available.length === 0) {
            this.difficultyDropdown.setVisible(false);
            if (slot) slot.style.display = 'none';
            return;
        }
        this.difficultyDropdown.setVisible(true);
        if (slot) slot.style.display = '';

        const sorted = [...available].sort((a, b) => a - b);
        const count = sorted.length;
        if (this.selectedDifficulty == null) this.selectedDifficulty = sorted[sorted.length - 1];

        const rankOf = (value: number) => sorted.indexOf(value) + 1;
        this.difficultyDropdown.setTriggerLabel(difficultyPercentLabel(rankOf(this.selectedDifficulty), count));
        this.difficultyDropdown.setOptions(sorted.map((value, i) => ({
            label: difficultyOptionLabel(i + 1, count),
            value: String(value),
            selected: value === this.selectedDifficulty,
        })));
    }
}
