// Pressed-key visual for mic input. Smooths detector frames and drops harmonic ghosts. Scoring never sees this.

import type { NoteTarget } from './NoteInput';
import { expectedPitches, type FrameNote } from './PolyphonOnsets';

const WINDOW_MS = 100;
const ON = 0.5;
const OFF = 0.2;
const GATE_S = 0.3;
// Semitones above an expected or stronger note: neighbor, fifth, octave, 19, 2 octaves, 28, 31, 34, 3 octaves, plus sub-octaves.
const GHOST_OFFSETS = [1, -1, 7, 12, 19, 24, 28, 31, 34, 36, -12, -24];

export class HeardKeys {
    /** Live set to assign to the scene's pressedKeys. */
    readonly keys = new Set<number>();
    private readonly duty = new Map<number, number>();
    private lastMs = performance.now();

    private readonly targets: readonly NoteTarget[];

    constructor(targets: readonly NoteTarget[]) { this.targets = targets; }

    /** Call per detector frame. Returns keys that just lit or cleared, for logging. */
    update(frame: readonly FrameNote[], songSec: number, nowMs = performance.now()): { on: number[]; off: number[] } {
        const w = Math.min(1, (nowMs - this.lastMs) / WINDOW_MS);
        this.lastMs = nowMs;
        const expected = expectedPitches(this.targets, songSec, GATE_S);
        const prob = new Map(frame.map(n => [n.midi, n.prob] as const));
        const present = new Set<number>();
        for (const n of frame) {
            const ghost = !expected.has(n.midi) && GHOST_OFFSETS.some(d =>
                expected.has(n.midi - d) || (prob.get(n.midi - d) ?? -1) >= n.prob);
            if (!ghost) present.add(n.midi);
        }
        for (const m of present) if (!this.duty.has(m)) this.duty.set(m, 0);
        const on: number[] = [], off: number[] = [];
        for (const [m, v] of this.duty) {
            const next = v * (1 - w) + (present.has(m) ? w : 0);
            if (next >= ON && !this.keys.has(m)) { this.keys.add(m); on.push(m); }
            else if (next < OFF && this.keys.delete(m)) off.push(m);
            if (next < 0.01) this.duty.delete(m); else this.duty.set(m, next);
        }
        return { on, off };
    }

    clear(): void { this.keys.clear(); this.duty.clear(); }
}
