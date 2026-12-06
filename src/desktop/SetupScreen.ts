import * as THREE from "three";
import type { App, IScreen } from "./App";
import { TUNER_ENABLED } from "./App";
import type { SongIndexEntry, SongIndexPart } from "../shared/SongIndex";
import type { ISongSource } from "../shared/SongSource";
import { ICON_MARKER, permissionState, pollPermission } from "../shared/PermissionState";
import { allowedInputs, setupCardState, setupPlay, songPlay, type InputChoice, type SetupInputs } from "../shared/SetupModel";
import { cardCopy, notReadyCopy, type CardCopy, type ChecklistMark } from "../shared/SetupCopy";
import { loadSavedInput, loadSettings, saveSavedInput, saveSettings } from "../shared/Settings";
import { micSource } from "../shared/MicSource";
import { midiSource, type MidiStatus } from "../shared/MidiSource";
import { Dropdown } from "./Dropdown";
import { bindGainSlider, bindMicDevice, paintMicMeter, populateMicDevices } from "./MicControls";
import { ActiveSceneScreen } from "./ActiveSceneScreen";

const BASE = import.meta.env.BASE_URL;
const INPUT_LABEL: Record<InputChoice, string> = { none: 'None', mic: 'Mic', midi: 'MIDI' };
const OFFERED: readonly InputChoice[] = ['none', 'mic', 'midi'];

const BACK_SVG = `<svg width="14" height="14" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M13.0908 14.3334C12.972 14.3334 12.9125 14.1898 12.9965 14.1058L17.7021 9.40022C17.9625 9.13987 17.9625 8.71776 17.7021 8.45741L16.2879 7.04319C16.0275 6.78284 15.6054 6.78284 15.3451 7.04319L6.8598 15.5285C6.59945 15.7888 6.59945 16.2109 6.8598 16.4713L8.27401 17.8855L8.27536 17.8868L15.3453 24.9568C15.6057 25.2172 16.0278 25.2172 16.2881 24.9568L17.7024 23.5426C17.9627 23.2822 17.9627 22.8601 17.7024 22.5998L12.9969 17.8944C12.9129 17.8104 12.9724 17.6668 13.0912 17.6668L26 17.6668C26.3682 17.6668 26.6667 17.3683 26.6667 17.0001V15.0001C26.6667 14.6319 26.3682 14.3334 26 14.3334L13.0908 14.3334Z" fill="currentColor"/></svg>`;
const TUNE_SVG = `<svg width="16" height="16" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M25.14 25.1089C25.0171 25.2532 24.8356 25.3333 24.646 25.3333H22.8124C22.1084 25.3333 21.7734 24.1872 22.2745 23.6927C23.9161 22.0729 24.9336 19.822 24.9336 17.3333C24.9336 12.3997 20.9336 8.39973 16 8.39973C11.0664 8.39973 7.06641 12.3997 7.06641 17.3333C7.06641 19.822 8.08389 22.0729 9.72555 23.6927C10.2266 24.1872 9.89155 25.3333 9.18762 25.3333H7.35398C7.16436 25.3333 6.98294 25.2532 6.86001 25.1089C5.07703 23.015 4 20.2991 4 17.3333C4 10.7057 9.3724 5.33333 16 5.33333C22.6276 5.33333 28 10.7057 28 17.3333C28 20.2991 26.923 23.015 25.14 25.1089Z" fill="currentColor"/><path d="M21.1992 14.3399C21.4595 14.0796 21.4595 13.6575 21.1992 13.3971L20.2564 12.4543C19.996 12.194 19.5739 12.194 19.3136 12.4543L16.4492 15.3187C16.4185 15.3493 16.3749 15.3629 16.332 15.3568C16.2236 15.3414 16.1127 15.3334 16 15.3334C14.7113 15.3334 13.6667 16.378 13.6667 17.6667C13.6667 18.9554 14.7113 20 16 20C17.2887 20 18.3333 18.9554 18.3333 17.6667C18.3333 17.5464 18.3242 17.4283 18.3067 17.313C18.3001 17.2696 18.3136 17.2255 18.3446 17.1945L21.1992 14.3399Z" fill="currentColor"/></svg>`;
const CHECK_SVG = (mark: ChecklistMark) => `<svg class="mk" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="none" stroke="${mark === 'todo' ? '#8b8b8b' : '#fff'}" stroke-width="1.5"/>${mark === 'done' ? '<path d="M4.8 8.3l2.2 2.2 4.2-4.4" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>' : ''}</svg>`;

function midiSupported(): boolean { return typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator; }

function esc(s: string): string {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Parts with a Setup page: Keys and stringed parts. */
export function hasSetup(part: SongIndexPart): boolean {
    return part.type === 'Keys' || (TUNER_ENABLED && !!part.tuningOffsets);
}

/** Song page Play: never asks. A granted mic is opened first so a saved Mic scores right away. */
export async function songPlayHitVisuals(type: string): Promise<boolean> {
    const saved = loadSavedInput(type);
    if (saved === 'midi') {
        // Scores once a keyboard is connected, no key press needed on the song page.
        await midiSource.refresh();
        const state = midiSource.current.state;
        return state === 'connected' || state === 'first-note';
    }
    if (saved !== 'mic') return false;
    const permission = await permissionState('microphone');
    if (permission === 'granted') await micSource.acquire();
    return songPlay({
        input: 'mic', permission: permission ?? 'prompt', midiSupported: true,
        micStreamOpen: !!micSource.current, midiPortCount: 0, firstNoteSeen: false,
    }).hitVisuals;
}

export class SetupScreen implements IScreen {
    private container: HTMLElement | null = null;
    private inputDropdown: Dropdown | null = null;
    private input: InputChoice;
    // null until the first read. A browser that can't report it reads as prompt.
    private permission: PermissionState | null = null;
    private stopPoll: (() => void) | null = null;
    private stopMidi: (() => void) | null = null;
    private midi: MidiStatus = midiSource.current;
    private cardKey = '';
    private modalOpen = false;
    private rafId = 0;
    private meterFill: HTMLElement | null = null;
    private keyHandler: ((e: KeyboardEvent) => void) | null = null;

    private app: App;
    private texture: THREE.Texture;
    private source: ISongSource;
    private entry: SongIndexEntry;
    private part: SongIndexPart;
    private selectedDifficulty: number | null;

    constructor(
        app: App, texture: THREE.Texture, source: ISongSource, entry: SongIndexEntry,
        part: SongIndexPart, selectedDifficulty: number | null,
    ) {
        this.app = app;
        this.texture = texture;
        this.source = source;
        this.entry = entry;
        this.part = part;
        this.selectedDifficulty = selectedDifficulty;
        const saved = loadSavedInput(part.type);
        this.input = OFFERED.includes(saved) && allowedInputs(part.type).includes(saved) ? saved : 'none';
    }

    mount(container: HTMLElement): void {
        this.container = container;
        container.innerHTML = `
            <div class="pre-screen su-screen">
                <button class="btn btn-dark pre-back" id="su-back" type="button">${BACK_SVG}<span>Song</span></button>
                <div class="pre-content">
                    <div class="su-row"><span class="su-lbl">Input</span><div class="su-in" id="su-input-slot"></div>
                        <button class="su-info" id="su-info" type="button" aria-label="About mic accuracy" hidden><img src="${BASE}setup-info-icon.svg" alt=""></button></div>
                    <div class="su-slot" id="su-card"></div>
                    <div class="pre-action-row">
                        <button class="btn btn-light btn-lg pre-play-btn" id="su-play" type="button">&#9654; Play</button>
                    </div>
                </div>
                <div class="su-slot" id="su-modal-slot"></div>
            </div>`;

        const choices = allowedInputs(this.part.type).filter(c => OFFERED.includes(c));
        this.inputDropdown = new Dropdown(container.querySelector<HTMLElement>('#su-input-slot')!, '', value => {
            this.selectInput(value as InputChoice);
            this.refreshInputDropdown(choices);
        });
        this.inputDropdown.root.classList.add('dropdown-fill');
        this.refreshInputDropdown(choices);

        container.querySelector('#su-back')!.addEventListener('click', () => this.back());
        container.querySelector('#su-play')!.addEventListener('click', () => this.play());
        container.querySelector('#su-info')!.addEventListener('click', () => this.openMicInfo());
        this.keyHandler = e => {
            if (e.key !== 'Escape') return;
            if (this.modalOpen) this.closeModal();
            else if (this.inputDropdown?.isOpen) this.inputDropdown.close();
            else this.back();
        };
        document.addEventListener('keydown', this.keyHandler);

        this.startInput();
        this.rafId = requestAnimationFrame(() => this.tick());
    }

    unmount(): void {
        cancelAnimationFrame(this.rafId);
        this.stopPoll?.();
        this.stopPoll = null;
        this.stopMidi?.();
        this.stopMidi = null;
        if (this.keyHandler) document.removeEventListener('keydown', this.keyHandler);
        this.keyHandler = null;
        this.inputDropdown?.destroy();
        this.inputDropdown = null;
        if (this.container) this.container.innerHTML = '';
        this.container = null;
        this.meterFill = null;
    }

    private refreshInputDropdown(choices: readonly InputChoice[]): void {
        this.inputDropdown?.setTriggerLabel(INPUT_LABEL[this.input]);
        this.inputDropdown?.setOptions(choices.map(c => ({ label: INPUT_LABEL[c], value: c, selected: c === this.input })));
    }

    private selectInput(choice: InputChoice): void {
        if (choice === this.input) return;
        this.input = choice;
        saveSavedInput(this.part.type, choice);
        if (choice !== 'mic') micSource.release();
        if (choice !== 'midi') midiSource.release();
        this.startInput();
    }

    // Restarts the permission poll for the current Input and redraws the card.
    private startInput(): void {
        this.stopPoll?.();
        this.stopPoll = null;
        this.stopMidi?.();
        this.stopMidi = null;
        this.permission = null;
        this.cardKey = '';
        const info = this.container?.querySelector<HTMLElement>('#su-info');
        if (info) info.hidden = !(this.part.type === 'Keys' && this.input === 'mic');
        if (this.input === 'mic') {
            this.stopPoll = pollPermission('microphone', state => this.onPermission(state ?? 'prompt'));
        } else if (this.input === 'midi' && midiSupported()) {
            this.midi = midiSource.current;
            this.stopMidi = midiSource.subscribe(s => { this.midi = s; this.renderCard(); });
            this.stopPoll = pollPermission('midi', state => this.onPermission(state ?? 'prompt'));
        }
        this.renderCard();
    }

    private onPermission(state: PermissionState): void {
        if (!this.container || this.input === 'none') return;
        this.permission = state;
        if (this.input === 'midi') {
            // MidiSource doesn't watch permission. A revoke while open must drop access before the re-read.
            if (state === 'denied') midiSource.release();
            if (state !== 'prompt') void midiSource.refresh();
            this.renderCard();
            return;
        }
        // Granted opens the mic with no prompt, so the controls get a live meter and device list.
        if (state === 'granted' && !micSource.current) void micSource.acquire().then(() => { if (this.input === 'mic') this.renderCard(true); });
        this.renderCard();
    }

    private inputs(): SetupInputs {
        return {
            input: this.input, permission: this.permission, midiSupported: midiSupported(),
            micStreamOpen: !!micSource.current, midiPortCount: this.midi.ports.length, firstNoteSeen: this.midi.state === 'first-note',
        };
    }

    // Redraws only when the card changes, so a slider drag or open select is never rebuilt under the user.
    private renderCard(force = false): void {
        const slot = this.container?.querySelector<HTMLElement>('#su-card');
        if (!slot) return;
        const state = setupCardState(this.inputs());
        const key = `${state}`;
        if (key === this.cardKey && !force) return;
        this.cardKey = key;
        this.meterFill = null;
        if (state === 'checking') { slot.innerHTML = ''; return; }
        if (state === 'micReady') { this.renderMicCard(slot); return; }

        const copy = cardCopy(state, 'desktop');
        if (copy.checklist.length) { this.renderChecklist(slot, copy); return; }
        const lock = `<img class="su-lock" src="${BASE}settings-switch.svg" alt="site settings icon">`;
        // One line per sentence or clause, with the settings icon drawn where the step marks it.
        const lines = copy.lines.flatMap(l => l.split(/(?<=[,.])\s+/))
            .map(l => `<span class="su-line">${esc(l).split(esc(ICON_MARKER)).join(lock)}</span>`).join('');
        slot.innerHTML = `<div class="su-card"><span class="su-title">${esc(copy.title)}</span>${lines}` +
            (copy.button ? `<button class="btn btn-light" id="su-request" type="button">${esc(copy.button)}</button>` : '') + '</div>';
        slot.querySelector('#su-request')?.addEventListener('click', () => {
            if (this.input === 'midi') {
                void midiSource.request().then(() => permissionState('midi')).then(s => this.onPermission(s ?? 'prompt'));
                return;
            }
            void micSource.acquire().then(() => permissionState('microphone')).then(s => this.onPermission(s ?? 'prompt'));
        });
    }

    private renderChecklist(slot: HTMLElement, copy: CardCopy): void {
        const lines = copy.lines.map(l => `<span class="su-line">${esc(l)}</span>`).join('');
        const steps = copy.checklist.map(c => `<div class="su-step${c.mark === 'todo' ? ' todo' : ''}">${CHECK_SVG(c.mark)}` +
            `<span class="tx">${esc(c.label)}${c.hint ? `<span class="sb">${esc(c.hint)}</span>` : ''}</span></div>`).join('');
        slot.innerHTML = `<div class="su-card">${lines}${steps}</div>`;
    }

    private renderMicCard(slot: HTMLElement): void {
        const gain = loadSettings().inputGain ?? 1;
        const tune = this.part.tuningOffsets && TUNER_ENABLED
            ? `<div class="su-microw"><button class="btn btn-dark su-tune" id="su-tune" type="button">${TUNE_SVG}<span>Tune</span></button></div>` : '';
        slot.innerHTML = `<div class="su-card">
            <div class="su-microw"><span class="su-lbl">Mic</span>
                <select class="tuner-select" id="su-mic-select"><option value="">Default mic</option></select>
                <div class="tuner-meter"><div class="tuner-meter-fill" id="su-meter-fill"></div></div></div>
            <div class="su-microw"><span class="su-lbl">Gain</span>
                <input type="range" class="tuner-gain-slider" id="su-gain" min="1" max="24" step="0.5" value="${gain}">
                <span id="tuner-gain-val">${gain}×</span></div>
            ${tune}</div>`;
        this.meterFill = slot.querySelector<HTMLElement>('#su-meter-fill');
        const select = slot.querySelector<HTMLSelectElement>('#su-mic-select')!;
        bindMicDevice(select);
        if (micSource.current) void populateMicDevices(select);
        bindGainSlider(slot.querySelector<HTMLInputElement>('#su-gain')!, slot.querySelector('#tuner-gain-val'));
        slot.querySelector('#su-tune')?.addEventListener('click', () => {
            this.commitInstrument();
            import('./TunerScreen').then(({ TunerScreen }) => {
                this.app.navigate(new TunerScreen(this.app, this.texture, this.source, this.entry, this.part, this.selectedDifficulty));
            });
        });
    }

    private tick(): void {
        if (!this.container) return;
        if (this.meterFill) paintMicMeter(this.meterFill);
        this.rafId = requestAnimationFrame(() => this.tick());
    }

    private commitInstrument(): void {
        const s = loadSettings();
        s.lastInstrumentType = this.part.type;
        saveSettings(s);
    }

    private back(): void {
        import('./PreSceneScreen').then(({ PreSceneScreen }) => {
            this.app.navigate(new PreSceneScreen(this.app, this.texture, this.source, this.entry, this.part, this.selectedDifficulty));
        });
    }

    private play(): void {
        const res = setupPlay(this.inputs());
        if (res.action === 'fixOrSkip') { this.openModal(res.name); return; }
        this.startSong(res.plan.hitVisuals);
    }

    private startSong(hitVisuals: boolean): void {
        this.commitInstrument();
        this.app.navigate(new ActiveSceneScreen(
            this.app, this.texture, this.source, this.entry, this.part, this.selectedDifficulty, hitVisuals,
        ));
    }

    private openModal(name: 'Mic' | 'MIDI'): void {
        const slot = this.container?.querySelector<HTMLElement>('#su-modal-slot');
        if (!slot) return;
        const copy = notReadyCopy(name);
        this.modalOpen = true;
        slot.innerHTML = `<div class="su-scrim"><div class="su-modal" role="dialog" aria-modal="true">
            <span class="su-title">${esc(copy.title)}</span><span class="su-line">${esc(copy.line)}</span>
            <div class="bar"><button class="btn btn-dark" id="su-fix" type="button">${esc(copy.fix)}</button>
            <button class="btn btn-light" id="su-skip" type="button">${esc(copy.skip)}</button></div></div></div>`;
        slot.querySelector('#su-fix')!.addEventListener('click', () => this.closeModal());
        // Skip plays unscored and keeps the saved Input.
        slot.querySelector('#su-skip')!.addEventListener('click', () => this.startSong(false));
        slot.querySelector<HTMLElement>('#su-fix')!.focus();
    }

    private openMicInfo(): void {
        const slot = this.container?.querySelector<HTMLElement>('#su-modal-slot');
        if (!slot) return;
        this.modalOpen = true;
        slot.innerHTML = `<div class="su-scrim"><div class="su-modal" role="dialog" aria-modal="true">
            <span class="su-title">Mic accuracy</span>
            <span class="su-line">Works best on single notes.<br>Chords are unreliable.</span>
            <span class="su-line">For better accuracy, connect a MIDI keyboard over USB.</span>
            <div class="bar"><button class="btn btn-light" id="su-ok" type="button">OK</button></div></div></div>`;
        const ok = slot.querySelector<HTMLElement>('#su-ok')!;
        ok.addEventListener('click', () => this.closeModal());
        ok.focus();
    }

    private closeModal(): void {
        this.modalOpen = false;
        const slot = this.container?.querySelector<HTMLElement>('#su-modal-slot');
        if (slot) slot.innerHTML = '';
    }
}
