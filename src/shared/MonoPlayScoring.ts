// Per-frame guitar/bass scoring from the mono detector, for hosts with no explicit seek hook (XR).

import { NoteScorer } from './NoteScorer';
import { MONO_SCORER_OPTIONS, monoObservations } from './MonoNoteAdapter';
import type { NoteTarget } from './NoteInput';
import type { PitchResult } from './PitchDetector';
import type { ChordScorer, RecentAudio } from './ChordCheck';

export interface MonoPlayOptions {
    targets: readonly NoteTarget[];
    notesDetected: Int8Array;
    time: { readonly currentSecond: number; readonly isPlaying: boolean; readonly playbackRate?: number };
    chords?: ChordScorer;
    grace: () => number | null;
    /** Clears the scene's result visuals after a seek or rollback. */
    onReset: () => void;
    onTick?: (sec: number, result: PitchResult | null) => void;
}

export class MonoPlayScoring {
    private readonly opts: MonoPlayOptions;
    private readonly scorer: NoteScorer;
    private last: number;

    constructor(opts: MonoPlayOptions) {
        this.opts = opts;
        this.last = opts.time.currentSecond;
        this.scorer = new NoteScorer(
            opts.targets, opts.notesDetected, () => opts.time.currentSecond, opts.grace,
            { ...MONO_SCORER_OPTIONS, skip: opts.chords?.owns },
        );
    }

    /** Call every frame while the mic is usable. A clock jump restarts the run. */
    tick(detect: () => PitchResult | null, audio: () => RecentAudio | null = () => null): void {
        const t = this.opts.time.currentSecond;
        if (t < this.last - 0.05 || t > this.last + 1) { this.scorer.reset(); this.opts.chords?.reset(); this.opts.onReset(); }
        this.last = t;
        if (!this.opts.time.isPlaying) return;
        const result = detect();
        this.opts.onTick?.(t, result);
        this.scorer.tick(monoObservations(result, t));
        this.opts.chords?.tick(t, this.opts.time.playbackRate ?? 1, audio);
    }
}

// A track muted this long is treated as dead.
export const MIC_MUTED_LIMIT_MS = 2000;
export const MIC_MAX_RESTARTS = 3;

/** Decides when a muted or ended mic track should be reopened. */
export class MicTrackWatch {
    private mutedSince: number | null = null;
    restarts = 0;

    check(track: { readyState: string; muted: boolean } | undefined, now: number): 'ok' | 'wait' | 'restart' | 'failed' {
        if (!track) return 'wait';
        const ended = track.readyState === 'ended';
        if (!ended && !track.muted) { this.mutedSince = null; return 'ok'; }
        this.mutedSince ??= now;
        if (!ended && now - this.mutedSince < MIC_MUTED_LIMIT_MS) return 'wait';
        if (this.restarts >= MIC_MAX_RESTARTS) return 'failed';
        this.restarts++;
        this.mutedSince = null;
        return 'restart';
    }
}
