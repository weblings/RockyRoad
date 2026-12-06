import * as THREE from "three";
import type { App, IScreen } from "./App";
import { TUNER_ENABLED } from "./App";
import { FretPlayerScene3D } from "../shared/FretPlayerScene3D";
import { resolveNotesForDifficulty } from "../shared/DifficultyResolve";
import { KeysPlayerScene3D } from "../shared/KeysPlayerScene3D";
import { fromHex } from "../shared/UIColor";
import { SongPlayer, SilentPlayer, type ISongPlayer } from "../shared/SongPlayer";
import type { SongStructure, SongInstrumentNotes, SongInstrumentPart, SongKeyboardNotes, SongInfo, SongSection } from "../shared/SongFormat";
import type { SongIndexEntry, SongIndexPart } from "../shared/SongIndex";
import type { ISongSource } from "../shared/SongSource";
import { loadSavedInput, loadSettings } from "../shared/Settings";
import { midiSource } from "../shared/MidiSource";
import { MidiScoring } from "../shared/MidiNoteAdapter";
import { NoteScorer } from "../shared/NoteScorer";
import { MONO_SCORER_OPTIONS, monoObservations, stringedTargets } from "../shared/MonoNoteAdapter";
import { micSource } from "../shared/MicSource";
import { NoteFramePipeline } from "../shared/NoteFramePipeline";
import { RunRecorder } from "../shared/FrameRecording";
import { MonoRunRecorder } from "../shared/MonoRunRecording";
import { ChordRunRecorder } from "../shared/ChordDebug";
import { chordEvents, ChordScorer } from "../shared/ChordCheck";
import { HitDeltaLog } from "../shared/NoteTimeMapper";
import { HeardKeys } from "../shared/HeardKeys";
import { PolyphonAdapter } from "../shared/PolyphonAdapter";
import { POLYPHON_LATENCY, polyphonConfigFromParams, polyphonOffsetFromParams } from "../shared/PolyphonConfig";
import { debugLog, debugOn } from "../shared/DebugLog";
import { Dropdown, type DropdownOption } from "./Dropdown";
import { difficultyOptionLabel, difficultyPercentLabel } from "../shared/DifficultyDisplay";

function formatTime(seconds: number): string {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
}

export class ActiveSceneScreen implements IScreen {
    private scene: FretPlayerScene3D | null = null;
    private keysScene: KeysPlayerScene3D | null = null;
    // Actual note range of the loaded chart — used when fullKeyboard is toggled off.
    private keysNoteMin = 21;
    private keysNoteMax = 108;
    private songPlayer: ISongPlayer | null = null;
    private container: HTMLElement | null = null;
    private totalDuration = 0;
    private sections: SongSection[] = [];

    // Cached chart data (guitar/bass only) — lets a mid-play Difficulty change rebuild the
    // highway from memory, no re-fetch, no audio interruption.
    private songStructure: SongStructure | null = null;
    private instrumentNotes: SongInstrumentNotes | null = null;
    private instrumentPart: SongInstrumentPart | null = null;
    private speedDropdown: Dropdown | null = null;
    private difficultyDropdown: Dropdown | null = null;

    // Scroll-back animation state — set by onSongRollback, consumed by onPreDraw.
    private rollbackFromTime: number | null = null;
    private rollbackToTime: number | null = null;
    private rollbackStartMs = 0;
    private static readonly ROLLBACK_ANIM_SECS = 0.8;

    private app: App;
    private texture: THREE.Texture;
    private source: ISongSource;
    private entry: SongIndexEntry;
    private part: SongIndexPart;
    private selectedDifficulty: number | null;
    private mockKeyHandler: ((e: KeyboardEvent) => void) | null = null;

    // Pitch detection borrows the shared mic. Null if denied or not a stringed instrument.
    private readonly hitVisuals: boolean;
    private noteScorer: NoteScorer | null = null;
    private monoRecorder: MonoRunRecorder | null = null;
    private monoDetected: Int8Array | null = null;
    private chordScorer: ChordScorer | null = null;
    private chordRecorder: ChordRunRecorder | null = null;

    // Keys parts with saved Input Mic are scored from the mic via Polyphon.
    private polyAdapter: PolyphonAdapter | null = null;
    private polyPipeline: NoteFramePipeline | null = null;
    private polyRecorder: RunRecorder | null = null;
    private polyDeltas: HitDeltaLog | null = null;
    private polyDetected: Int8Array | null = null;

    // Keys parts scored from a MIDI keyboard (saved Input is MIDI).
    private midiScoring: MidiScoring | null = null;
    private stopMidiNotes: (() => void) | null = null;

    constructor(
        app: App,
        texture: THREE.Texture,
        source: ISongSource,
        entry: SongIndexEntry,
        part: SongIndexPart,
        selectedDifficulty: number | null = null,
        // False plays unscored: no mic scorer and no mic prompt.
        hitVisuals = true,
    ) {
        this.hitVisuals = hitVisuals;
        this.app = app;
        this.texture = texture;
        this.source = source;
        this.entry = entry;
        this.part = part;
        this.selectedDifficulty = selectedDifficulty;
    }

    async mount(container: HTMLElement): Promise<void> {
        this.container = container;

        const readJson = async <T>(filename: string): Promise<T> => {
            const resp = await fetch(this.source.getFileUrl(this.entry, filename));
            if (!resp.ok) throw new Error(`Failed to load ${filename}: HTTP ${resp.status}`);
            return resp.json() as Promise<T>;
        };

        const [songStructure, songInfo] = await Promise.all([
            readJson<SongStructure>('arrangement.json'),
            readJson<SongInfo>('song.json'),
        ]);

        const settings = loadSettings();

        if (this.part.type === 'Keys') {
            const keyboardNotes = await readJson<SongKeyboardNotes>(`${this.part.name}.json`);
            this.sections = keyboardNotes.Sections ?? [];
            // Store actual note range so fullKeyboard can be toggled live.
            const midiNotes = keyboardNotes.Notes.map(n => n.Note);
            this.keysNoteMin = Math.max(21,  Math.min(...midiNotes) - 1);
            this.keysNoteMax = Math.min(108, Math.max(...midiNotes) + 1);
            this.keysScene = new KeysPlayerScene3D(
                this.app.renderer, this.texture, songStructure, keyboardNotes,
            );
            this.keysScene.minKey = settings.fullKeyboard ? 21  : this.keysNoteMin;
            this.keysScene.maxKey = settings.fullKeyboard ? 108 : this.keysNoteMax;
            this.keysScene.syncHighwayBounds();
            this.keysScene.topDown        = settings.keysTopDown;
            this.keysScene.rightHandColor = fromHex(settings.keysRightHandColor);
            this.keysScene.leftHandColor  = fromHex(settings.keysLeftHandColor);
            if (settings.skipIntro) {
                const skipTarget = keyboardNotes.Notes[0]?.TimeOffset ?? 0;
                if (skipTarget > 0) this.keysScene.currentSecond = skipTarget;
            }
        } else {
            this.songStructure = songStructure;
            this.instrumentNotes = await readJson<SongInstrumentNotes>(`${this.part.name}.json`);
            this.instrumentPart =
                songInfo.InstrumentParts.find(p => p.InstrumentName === this.part.name) ??
                songInfo.InstrumentParts[0];

            const resolvedNotes = this.resolveGuitarNotes();
            this.buildGuitarScene(resolvedNotes);
            this.sections = resolvedNotes.Sections?.length > 0
                ? resolvedNotes.Sections
                : (songStructure.Sections ?? []);
            if (settings.skipIntro) {
                const skipTarget = resolvedNotes.Notes[0]?.TimeOffset ?? 0;
                if (skipTarget > 0) this.scene!.currentSecond = skipTarget;
            }
        }

        let player: ISongPlayer;
        try {
            const audioUrl = this.source.getFileUrl(this.entry, 'song.ogg');
            const songPlayer = new SongPlayer();
            await songPlayer.loadSong(audioUrl);
            player = songPlayer;
        } catch {
            player = new SilentPlayer(songInfo.SongLengthSeconds ?? 0);
        }
        this.songPlayer = player;

        this.totalDuration = player.duration;

        this.app.activeScene = this.scene ?? this.keysScene;
        this.app.activeInstrumentType = this.part.type;

        this.setupNoteDetection();
        void this.setupPolyphon();
        this.setupMidi();

        this.app.onSongPause = () => {
            if (!this.songPlayer?.isPlaying) return null;
            const pos = this.songPlayer.currentSecond;
            this.songPlayer.pause();
            return pos;
        };
        // onSongRollback: fires immediately when a resume-with-countdown begins.
        // Starts the scroll-back animation and marks the grace period.
        this.app.onSongRollback = (seconds: number) => {
            if ((!this.scene && !this.keysScene) || !this.songPlayer) return;
            this.rollbackFromTime = this.songPlayer.currentSecond;
            this.rollbackToTime   = seconds;
            this.rollbackStartMs  = performance.now();
            if (this.scene) this.scene.gracePeriodEndTime = this.rollbackFromTime;
            this.songPlayer.seekTo(seconds);
            this.noteScorer?.reset();
            this.chordScorer?.reset();
            this.monoRecorder?.reset();
            this.resetPolyphon();
        };
        // onSongResume: fires after the countdown completes — audio only.
        // Scene position was already set by onSongRollback / animation.
        this.app.onSongResume = (seconds: number) => {
            this.songPlayer?.seekTo(seconds);
            this.songPlayer?.play();
        };
        this.app.onSettingsChange = (s) => {
            if (this.scene) {
                this.scene.boldText           = s.boldText;
                this.scene.invertStrings      = s.invertStrings;
                this.scene.leftyMode          = s.leftyMode;
                this.scene.noteNumbersDesktop = s.noteNumbersDesktop;
                this.scene.noteNumbersXR      = s.noteNumbersXR;
            }
            if (this.keysScene) {
                this.keysScene.minKey = s.fullKeyboard ? 21  : this.keysNoteMin;
                this.keysScene.maxKey = s.fullKeyboard ? 108 : this.keysNoteMax;
                this.keysScene.syncHighwayBounds();
                this.keysScene.topDown        = s.keysTopDown;
                this.keysScene.rightHandColor = fromHex(s.keysRightHandColor);
                this.keysScene.leftHandColor  = fromHex(s.keysLeftHandColor);
            }
        };

        this.buildOverlay(container);

        // Countdown before first playback, matching XR's entry behavior — same rollback+3-2-1
        // flow already used elsewhere in this screen (play/pause button, seek release, settings
        // close), just also triggered here rather than starting audio immediately on mount.
        this.app.resumeWithCountdown(0);

        // Press M to toggle mock detection (2 hits / 1 miss cycle).
        this.mockKeyHandler = (e: KeyboardEvent) => {
            if (e.key !== 'm' && e.key !== 'M') return;
            if (!this.scene) return;
            this.scene.mockDetection = !this.scene.mockDetection;
            this.scene.resetMockDetection();
        };
        window.addEventListener('keydown', this.mockKeyHandler);
    }

    // Swaps in the AlternateLevels-resolved note set for the currently selected difficulty —
    // no-op (returns instrumentNotes.Notes unchanged) when selectedDifficulty is null.
    private resolveGuitarNotes(): SongInstrumentNotes {
        return {
            ...this.instrumentNotes!,
            Notes: resolveNotesForDifficulty(this.instrumentNotes!, this.selectedDifficulty),
        };
    }

    private buildGuitarScene(resolvedNotes: SongInstrumentNotes): void {
        const settings = loadSettings();
        this.scene = new FretPlayerScene3D(
            this.app.renderer, this.texture, this.songStructure!, resolvedNotes, this.instrumentPart!,
        );
        this.scene.boldText           = settings.boldText;
        this.scene.invertStrings      = settings.invertStrings;
        this.scene.leftyMode          = settings.leftyMode;
        this.scene.noteNumbersDesktop = settings.noteNumbersDesktop;
        this.scene.noteNumbersXR      = settings.noteNumbersXR;
    }

    // Stringed instruments only. Called at mount and again after a difficulty rebuild.
    private setupNoteDetection(): void {
        if (!this.hitVisuals || !TUNER_ENABLED || !this.part.tuningOffsets || !this.scene) return;
        const { notes, notesDetected, chords } = this.scene.detectionState();
        const events = chordEvents(notes, chords, this.part.tuningOffsets);
        this.chordScorer = new ChordScorer(events, notesDetected, () => this.scene?.gracePeriodEndTime ?? null);
        this.noteScorer = new NoteScorer(
            stringedTargets(notes, this.part.tuningOffsets),
            notesDetected,
            () => this.songPlayer?.currentSecond ?? 0,
            () => this.scene?.gracePeriodEndTime ?? null,
            { ...MONO_SCORER_OPTIONS, skip: this.chordScorer.owns },
        );
        // A difficulty rebuild starts a fresh run, so close the previous one first.
        if (this.monoRecorder && this.monoDetected) this.monoRecorder.end(this.monoDetected);
        this.monoRecorder = null;
        this.monoDetected = null;
        if (debugOn('mono-frames')) {
            this.monoRecorder = new MonoRunRecorder((event, data) => debugLog('mono-frames', event, data));
            this.monoRecorder.start(notes, this.part.tuningOffsets);
            this.monoDetected = notesDetected;
        }
        if (debugOn('chord-frames')) {
            this.chordRecorder?.end();
            this.chordRecorder = new ChordRunRecorder(events);
        }
        void micSource.acquire(); // shared, so a rebuild or skipped tuner never re-prompts
    }

    // Keys only, when the saved Input is Mic. URL pp.* params still tune the config.
    private async setupPolyphon(): Promise<void> {
        const params = new URLSearchParams(location.search);
        if (!this.hitVisuals || !this.keysScene || !this.songPlayer || loadSavedInput('Keys') !== 'mic') return;
        const { notes, notesDetected } = this.keysScene.detectionState();
        const player = this.songPlayer;
        const targets = notes.map(n => ({ time: n.TimeOffset, midi: n.Note }));
        const deltas = new HitDeltaLog();
        const config = polyphonConfigFromParams(params);
        const latency = POLYPHON_LATENCY;
        const devOffset = polyphonOffsetFromParams(params);
        const scorer = { tolerance: 0, octaveFold: false };
        const recorder = new RunRecorder((event, data) => debugLog('polyphon-frames', event, data));
        recorder.start({ source: 'polyphon', config, latency, devOffset, scorer, targets });
        this.polyDetected = notesDetected;
        this.polyDeltas = deltas;
        this.polyRecorder = recorder;
        const pipeline = new NoteFramePipeline({
            targets, notesDetected, time: player, latency: () => latency, config, scorer, devOffset,
            onHit: deltas.record,
        });
        this.polyPipeline = pipeline;
        const heard = new HeardKeys(targets);
        this.keysScene.pressedKeys = heard.keys;
        const adapter = new PolyphonAdapter({
            config,
            onFrame: frame => {
                const { on, off } = heard.update(frame, player.currentSecond);
                for (const midi of on) debugLog('polyphon', 'key-on', { midi, sec: player.currentSecond });
                for (const midi of off) debugLog('polyphon', 'key-off', { midi, sec: player.currentSecond });
                recorder.frame({ sec: player.currentSecond, playing: player.isPlaying, rate: player.playbackRate }, frame);
                pipeline.feed(frame);
            },
            onError: err => debugLog('polyphon', 'error', { message: String(err) }),
        });
        this.polyAdapter = adapter;
        const ok = await adapter.start();
        if (this.polyAdapter !== adapter) { adapter.stop(); return; } // unmounted while starting
        debugLog('polyphon', 'play-start', { ok, notes: targets.length });
    }

    // Keys only, when the saved Input is MIDI. Scores Note On events like the mic path scores onsets.
    private setupMidi(): void {
        if (!this.hitVisuals || !this.keysScene || !this.songPlayer || loadSavedInput('Keys') !== 'midi') return;
        const { notes, notesDetected } = this.keysScene.detectionState();
        const scoring = new MidiScoring({
            targets: notes.map(n => ({ time: n.TimeOffset, midi: n.Note })),
            notesDetected,
            time: this.songPlayer,
        });
        this.midiScoring = scoring;
        this.keysScene.pressedKeys = midiSource.held;
        this.stopMidiNotes = midiSource.onNote(e => scoring.noteOn(e.note));
        void midiSource.refresh(); // reopens access if the page reloaded with it already granted
    }

    private resetPolyphon(): void {
        this.midiScoring?.reset();
        if (this.polyPipeline) {
            this.polyPipeline.reset();
            this.polyRecorder?.reset();
            this.polyDeltas?.clear();
        }
        if (this.polyPipeline || this.midiScoring) this.keysScene?.resetDetection();
    }

    private logPolyphonSummary(): void {
        const d = this.polyDetected;
        if (!d || !this.polyAdapter) return;
        let hits = 0, misses = 0;
        for (let i = 0; i < d.length; i++) { if (d[i] === 1) hits++; else if (d[i] === -1) misses++; }
        debugLog('polyphon', 'play-summary', {
            hits, misses, pending: d.length - hits - misses,
            meanDeltaMs: Math.round(this.polyDeltas?.meanMs() ?? 0),
        });
    }

    // Difficulty change mid-play — rebuilds the highway from the chart data already cached at
    // mount, no re-fetch, songPlayer/audio never touched. Sections don't need rebuilding:
    // resolveNotesForDifficulty() only ever touches Notes, phrase/section boundaries are the
    // same at every tier.
    private rebuildGuitarScene(newDifficulty: number): void {
        this.selectedDifficulty = newDifficulty;
        const resolvedNotes = this.resolveGuitarNotes();
        this.scene?.destroy();
        this.buildGuitarScene(resolvedNotes);
        this.scene!.currentSecond = this.songPlayer?.currentSecond ?? 0;
        this.app.activeScene = this.scene;
        this.setupNoteDetection();
    }

    private refreshDifficultyDropdown(): void {
        if (!this.difficultyDropdown) return;
        const available = this.part.availableDifficulties ?? [];
        if (available.length === 0) return;

        const sorted = [...available].sort((a, b) => a - b);
        const count = sorted.length;
        if (this.selectedDifficulty == null) this.selectedDifficulty = sorted[sorted.length - 1];

        const rankOf = (value: number) => sorted.indexOf(value) + 1;
        this.difficultyDropdown.setTriggerLabel(difficultyPercentLabel(rankOf(this.selectedDifficulty), count));
        this.difficultyDropdown.setOptions(sorted.map((value, i): DropdownOption => ({
            label: difficultyOptionLabel(i + 1, count),
            value: String(value),
            selected: value === this.selectedDifficulty,
        })));
    }

    private buildOverlay(container: HTMLElement): void {
        const dur = this.totalDuration;
        const durStr = formatTime(dur);
        const PLAY_SVG  = `<svg width="14" height="14" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M10.6667 6.6548C10.6667 6.10764 11.2894 5.79346 11.7295 6.11862L24.377 15.4634C24.7377 15.7298 24.7377 16.2692 24.3771 16.5357L11.7295 25.8813C11.2895 26.2065 10.6667 25.8923 10.6667 25.3451L10.6667 6.6548Z" fill="currentColor"/></svg>`;
        const PAUSE_SVG = `<svg width="14" height="14" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><rect x="7" y="6" width="6" height="20" rx="1" fill="currentColor"/><rect x="19" y="6" width="6" height="20" rx="1" fill="currentColor"/></svg>`;

        container.innerHTML = `
            <div id="active-overlay">
                <div class="active-bar">
                    <button class="btn btn-dark active-back-btn" id="active-back" type="button">
                        <svg width="14" height="14" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M13.0908 14.3334C12.972 14.3334 12.9125 14.1898 12.9965 14.1058L17.7021 9.40022C17.9625 9.13987 17.9625 8.71776 17.7021 8.45741L16.2879 7.04319C16.0275 6.78284 15.6054 6.78284 15.3451 7.04319L6.8598 15.5285C6.59945 15.7888 6.59945 16.2109 6.8598 16.4713L8.27401 17.8855L8.27536 17.8868L15.3453 24.9568C15.6057 25.2172 16.0278 25.2172 16.2881 24.9568L17.7024 23.5426C17.9627 23.2822 17.9627 22.8601 17.7024 22.5998L12.9969 17.8944C12.9129 17.8104 12.9724 17.6668 13.0912 17.6668L26 17.6668C26.3682 17.6668 26.6667 17.3683 26.6667 17.0001V15.0001C26.6667 14.6319 26.3682 14.3334 26 14.3334L13.0908 14.3334Z" fill="currentColor"/></svg>
                        <span>Library</span>
                    </button>
                    <button class="active-play-btn" id="active-play" type="button">${PLAY_SVG}</button>
                    <span class="active-time" id="active-time">0:00</span>
                    <div class="active-seek-wrap">
                        <div class="seek-track" id="active-seek">
                            <div class="seek-fill" id="active-seek-fill"></div>
                            <div id="active-sections"></div>
                            <div class="seek-thumb" id="active-seek-thumb"></div>
                        </div>
                    </div>
                    <span class="active-duration">${durStr}</span>
                    <div id="active-speed-slot"></div>
                    <div id="active-difficulty-slot"></div>
                    <button class="btn btn-dark active-back-btn" id="active-settings" type="button">
                        <svg width="14" height="14" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="M13.3321 4C12.598 4 11.9728 4.50932 11.8154 5.22745L11.4396 6.96752C10.8867 7.19965 10.3672 7.49361 9.88904 7.84127L8.19799 7.29239C7.50395 7.06339 6.74634 7.35056 6.37926 7.98082L4.71259 10.8636C4.34551 11.4939 4.48613 12.2948 5.04981 12.7627L6.42361 13.9071C6.38394 14.2002 6.36329 14.4981 6.36329 14.8C6.36329 15.1019 6.38394 15.3998 6.42361 15.6929L5.04981 16.8373C4.48613 17.3052 4.34551 18.1061 4.71259 18.7364L6.37926 21.6192C6.74634 22.2494 7.50395 22.5366 8.19799 22.3076L9.88904 21.7587C10.3672 22.1064 10.8867 22.4003 11.4396 22.6325L11.8154 24.3725C11.9728 25.0907 12.598 25.6 13.3321 25.6H16.6654C17.3994 25.6 18.0247 25.0907 18.182 24.3725L18.5579 22.6325C19.1107 22.4003 19.6303 22.1064 20.1084 21.7587L21.7995 22.3076C22.4935 22.5366 23.2511 22.2494 23.6182 21.6192L25.2849 18.7364C25.6519 18.1061 25.5113 17.3052 24.9476 16.8373L23.5738 15.6929C23.6135 15.3998 23.6342 15.1019 23.6342 14.8C23.6342 14.4981 23.6135 14.2002 23.5738 13.9071L24.9476 12.7627C25.5113 12.2948 25.6519 11.4939 25.2849 10.8636L23.6182 7.98082C23.2511 7.35056 22.4935 7.06339 21.7995 7.29239L20.1084 7.84127C19.6303 7.49361 19.1107 7.19965 18.5579 6.96752L18.182 5.22745C18.0247 4.50932 17.3994 4 16.6654 4H13.3321ZM14.9987 18.4C16.9869 18.4 18.5987 16.7882 18.5987 14.8C18.5987 12.8118 16.9869 11.2 14.9987 11.2C13.0105 11.2 11.3987 12.8118 11.3987 14.8C11.3987 16.7882 13.0105 18.4 14.9987 18.4Z" fill="currentColor"/></svg>
                        <span>Settings</span>
                    </button>
                </div>
            </div>`;

        const overlay    = container.querySelector('#active-overlay') as HTMLElement;
        const seekTrack  = container.querySelector('#active-seek') as HTMLElement;
        const fillEl     = container.querySelector('#active-seek-fill') as HTMLElement;
        const thumbEl    = container.querySelector('#active-seek-thumb') as HTMLElement;
        const timeEl     = container.querySelector('#active-time') as HTMLElement;
        const playBtn    = container.querySelector('#active-play') as HTMLButtonElement;
        const sectionsDiv = container.querySelector('#active-sections') as HTMLElement;

        // Section tick marks
        if (dur > 0) {
            for (const section of this.sections) {
                const t = section.StartTime;
                if (t == null || t <= 0) continue;
                const pct = Math.min(t / dur * 100, 100);
                const tick = document.createElement('div');
                tick.className = 'seek-section-tick';
                tick.style.left = `${pct}%`;
                tick.title = section.Name;
                sectionsDiv.appendChild(tick);
            }
        }

        // Auto-hide bar after 3s of inactivity (only while playing)
        let hideTimer: ReturnType<typeof setTimeout> | null = null;
        const scheduleHide = () => {
            if (hideTimer) clearTimeout(hideTimer);
            if (this.songPlayer?.isPlaying) {
                hideTimer = setTimeout(() => overlay.classList.add('bar-hidden'), 3000);
            }
        };
        const showBar = () => {
            overlay.classList.remove('bar-hidden');
            scheduleHide();
        };
        overlay.addEventListener('mousemove', showBar);
        showBar(); // visible on mount

        // Scrubbing state
        let isScrubbing = false;
        let wasPlayingBeforeScrub = false;
        let prevIsPlaying = true;

        const getPct = (e: PointerEvent): number => {
            const rect = seekTrack.getBoundingClientRect();
            return Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        };
        const setScrubPos = (pct: number): number => {
            const t = pct * dur;
            fillEl.style.width  = `${pct * 100}%`;
            thumbEl.style.left  = `calc(${pct * 100}% - 10px)`;
            timeEl.textContent  = formatTime(t);
            const activeScene = this.scene ?? this.keysScene;
            if (activeScene) activeScene.currentSecond = t;
            return t;
        };

        seekTrack.addEventListener('pointerdown', (e) => {
            isScrubbing = true;
            wasPlayingBeforeScrub = this.songPlayer?.isPlaying ?? false;
            if (wasPlayingBeforeScrub) this.songPlayer?.pause();
            seekTrack.setPointerCapture(e.pointerId);
            setScrubPos(getPct(e));
        });
        seekTrack.addEventListener('pointermove', (e) => {
            if (!isScrubbing) return;
            setScrubPos(getPct(e));
        });
        seekTrack.addEventListener('pointerup', (e) => {
            if (!isScrubbing) return;
            const t = setScrubPos(getPct(e));
            this.songPlayer?.seekTo(t);
            this.resetPolyphon();
            if (wasPlayingBeforeScrub) {
                this.app.resumeWithCountdown(t);
                scheduleHide();
            } else {
                showBar();
            }
            isScrubbing = false;
        });

        // Play/pause button — resume uses the same 3-2-1 countdown as settings close.
        playBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (this.songPlayer?.isPlaying) {
                this.songPlayer.pause();
                showBar(); // always visible while paused
            } else {
                const pausedAt = this.songPlayer?.currentSecond ?? 0;
                this.app.resumeWithCountdown(pausedAt);
                scheduleHide();
            }
        });

        // Speed dropdown — preset-only (20%–200% in 20% steps), same values and same shape as
        // XR's as-speed-dropdown. Percentage labels, not "1×" multiplier notation — matches both
        // XR's Speed dropdown and this bar's own Difficulty dropdown. No more fine +/- stepping
        // now that the stepper buttons are gone.
        const SPEED_PRESET_STEP = 0.2, SPEED_MAX = 2.0;
        const speedLabel = (v: number) => `${Math.round(v * 100)}%`;
        const speedPresets: number[] = [];
        for (let r = SPEED_PRESET_STEP; r <= SPEED_MAX + 0.001; r += SPEED_PRESET_STEP) {
            speedPresets.push(Math.round(r / SPEED_PRESET_STEP) * SPEED_PRESET_STEP);
        }
        const setSpeed = (rate: number) => {
            if (!this.songPlayer) return;
            this.songPlayer.playbackRate = rate;
            this.speedDropdown?.setTriggerLabel(`Speed: ${speedLabel(rate)}`);
            this.speedDropdown?.setOptions(speedPresets.map((v): DropdownOption => ({
                label: speedLabel(v), value: v.toFixed(2), selected: Math.abs(v - rate) < 0.001,
            })));
            showBar();
        };
        const speedSlot = container.querySelector<HTMLElement>('#active-speed-slot')!;
        this.speedDropdown = new Dropdown(speedSlot, '', (value) => setSpeed(Number(value)));
        setSpeed(1);

        // Difficulty dropdown — hidden entirely when the part has no AvailableDifficulties
        // (e.g. Keys), same gating as XR's as-difficulty-dropdown. Selecting a value rebuilds
        // the highway live (see rebuildGuitarScene()) — no audio interruption.
        const difficultySlot = container.querySelector<HTMLElement>('#active-difficulty-slot')!;
        if (this.part.availableDifficulties?.length) {
            this.difficultyDropdown = new Dropdown(difficultySlot, '', (value) => {
                this.rebuildGuitarScene(Number(value));
                this.refreshDifficultyDropdown();
                showBar();
            });
            this.refreshDifficultyDropdown();
        } else {
            difficultySlot.style.display = 'none';
        }

        // Back button
        container.querySelector('#active-back')!.addEventListener('click', e => {
            e.stopPropagation();
            import('./SongLibraryScreen').then(({ SongLibraryScreen }) => {
                this.app.navigate(new SongLibraryScreen(this.app, this.texture));
            });
        });

        // Settings button
        container.querySelector('#active-settings')!.addEventListener('click', e => {
            e.stopPropagation();
            this.app.openSettings();
        });

        // onPreDraw: keep seek bar and play button in sync with audio clock.
        this.app.onPreDraw = () => {
            const activeScene = this.scene ?? this.keysScene;
            if (!activeScene || !this.songPlayer) return;

            // Scorer sweeps misses every frame, onsets arrive via the adapter callback.
            this.polyPipeline?.sweep();
            this.midiScoring?.sweep();

            // Drive note detection every frame
            if (this.noteScorer) {
                const result = micSource.current?.detect() ?? null;
                this.monoRecorder?.tick({
                    sec: this.songPlayer.currentSecond,
                    hz: result?.frequency ?? null,
                    grace: this.scene?.gracePeriodEndTime ?? null,
                });
                this.noteScorer.tick(monoObservations(result, this.songPlayer.currentSecond));
                if (this.songPlayer.isPlaying) {
                    this.chordScorer?.tick(
                        this.songPlayer.currentSecond, this.songPlayer.playbackRate,
                        () => micSource.current?.recentAudio() ?? null,
                    );
                }
                this.chordRecorder?.tick(
                    micSource.current, micSource.currentStream?.getAudioTracks()[0]?.label ?? '',
                    this.songPlayer.currentSecond, this.songPlayer.isPlaying,
                );
            }

            let displayTime: number;
            if (this.rollbackFromTime !== null && this.rollbackToTime !== null) {
                const elapsed  = (performance.now() - this.rollbackStartMs) / 1000;
                const progress = Math.min(elapsed / ActiveSceneScreen.ROLLBACK_ANIM_SECS, 1);
                // Ease-out cubic: decelerates as it reaches the target
                const eased    = 1 - Math.pow(1 - progress, 3);
                displayTime = this.rollbackFromTime + (this.rollbackToTime - this.rollbackFromTime) * eased;
                activeScene.currentSecond = displayTime;
                if (progress >= 1) { this.rollbackFromTime = null; this.rollbackToTime = null; }
            } else {
                displayTime = this.songPlayer.currentSecond;
                activeScene.currentSecond = displayTime;
            }

            if (!isScrubbing && dur > 0) {
                const pct = displayTime / dur * 100;
                fillEl.style.width  = `${pct}%`;
                thumbEl.style.left  = `calc(${pct}% - 10px)`;
                timeEl.textContent  = formatTime(displayTime);
            }

            const playing = this.songPlayer.isPlaying;
            if (playing !== prevIsPlaying) {
                // Only swap the icon on an actual state change - replacing it every frame
                // destroys/recreates the <svg> node under the pointer, which can swallow a
                // click that started on the icon before this ran again.
                playBtn.innerHTML = playing ? PAUSE_SVG : PLAY_SVG;
            }

            // Song just ended naturally — show bar so user can navigate away
            if (prevIsPlaying && !playing) showBar();
            prevIsPlaying = playing;
        };
    }

    unmount(): void {
        this.logPolyphonSummary();
        if (this.polyDetected) this.polyRecorder?.end(this.polyDetected);
        if (this.monoDetected) this.monoRecorder?.end(this.monoDetected);
        this.monoRecorder = null;
        this.monoDetected = null;
        this.chordRecorder?.end();
        this.chordRecorder = null;
        this.stopMidiNotes?.();
        this.stopMidiNotes = null;
        this.midiScoring = null;
        this.polyAdapter?.stop();
        this.polyAdapter = null;
        this.polyPipeline = null;
        this.polyRecorder = null;
        this.polyDeltas = null;
        this.polyDetected = null;
        if (this.mockKeyHandler) { window.removeEventListener('keydown', this.mockKeyHandler); this.mockKeyHandler = null; }
        this.songPlayer?.pause();
        this.scene?.destroy();
        this.keysScene?.destroy();
        this.speedDropdown?.destroy();
        this.difficultyDropdown?.destroy();
        this.speedDropdown = null;
        this.difficultyDropdown = null;
        this.noteScorer    = null;
        this.chordScorer   = null;
        this.rollbackFromTime = null;
        this.rollbackToTime   = null;
        this.app.activeScene          = null;
        this.app.activeInstrumentType = null;
        this.app.onPreDraw            = null;
        this.app.onSongPause       = null;
        this.app.onSongRollback    = null;
        this.app.onSongResume      = null;
        this.app.onSettingsChange  = null;
        if (this.container) this.container.innerHTML = '';
        this.scene      = null;
        this.keysScene  = null;
        this.songPlayer = null;
        this.container  = null;
    }
}
