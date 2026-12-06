// Adapts MIDI Note On events to NoteScorer. Exact integer pitch, so no detector latency term.

import type { NoteObservation, NoteTarget } from './NoteInput';
import { NoteScorer, type NoteScorerOptions } from './NoteScorer';
import { NoteTimeMapper, type LatencyBreakdown, type TimeSource } from './NoteTimeMapper';

export const MIDI_SCORER_OPTIONS: Partial<NoteScorerOptions> = {
    tolerance: 0, octaveFold: false, maxOctaves: Infinity,
};

// Wired MIDI has no detector term. Output is the audio path to the player's ears.
export const MIDI_LATENCY: LatencyBreakdown = { detector: 0, input: 0.005, delivery: 0.005, output: 0.03 };

export interface MidiScoringOptions {
    targets: readonly NoteTarget[];
    notesDetected: Int8Array;
    time: TimeSource;
    latency?: () => LatencyBreakdown;
    devOffset?: number;
    onHit?: (obs: NoteObservation, target: NoteTarget, index: number) => void;
}

export class MidiScoring {
    private readonly mapper: NoteTimeMapper;
    private readonly scorer: NoteScorer;

    constructor(opts: MidiScoringOptions) {
        this.mapper = new NoteTimeMapper(opts.time, opts.latency ?? (() => MIDI_LATENCY));
        this.mapper.devOffset = opts.devOffset ?? 0;
        this.scorer = new NoteScorer(
            opts.targets, opts.notesDetected, () => this.mapper.latencyAdjustedSecond(),
            () => null, // Keys has no grace period yet
            { ...MIDI_SCORER_OPTIONS, onHit: opts.onHit },
        );
    }

    /** Call from the Note On callback. Ignored while paused. */
    noteOn(midi: number): void {
        this.scorer.tick(this.mapper.map([{ midi, confidence: 1 }]));
    }

    /** Miss sweep for the render loop. */
    sweep(): void { this.scorer.tick([]); }

    /** Seek or rollback. */
    reset(): void { this.scorer.reset(); }
}
