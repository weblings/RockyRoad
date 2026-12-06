// Mic chord scoring: is the chart's chord in the audio? It verifies, it doesn't identify.
// Settings come from recorded takes (RockyRoad-kyq), rerun them with tools/chord-eval.ts.

import type { SongChordDefinition, SongNote } from './SongFormat';
import { ESongNoteTechnique } from './SongFormat';
import { STANDARD_BASE_NOTES } from './SongIndex';

export const CHORD_WINDOW = 16384;
// Real seconds after the chord time at which the last CHORD_WINDOW samples are checked.
export const CHORD_CHECKS = [0.4, 0.52];
const THRESHOLD = 0.44;
// Two-pitch shapes (power chords) explain less of a strum, so they get a lower bar.
const POWER_THRESHOLD = 0.38;
const MIN_RMS = 0.00005;
const HARMONICS = [0, 12, 19.02, 24];
const PITCH_TOL = 0.25;
const FFT_SIZE = 65536;

export interface ChordEvent {
    time: number;
    name: string;
    midis: number[];
    /** Indices into the chart notes that share this time. */
    indices: number[];
    /** Two or more pitches, or a note with no String of its own. */
    isChord: boolean;
    muted: boolean;
}

/** Notes sharing a time become one event. A chord with no String comes from its definition. */
export function chordEvents(
    notes: readonly SongNote[], chords: readonly SongChordDefinition[], offsets: readonly number[],
): ChordEvent[] {
    const base = STANDARD_BASE_NOTES[offsets.length] ?? [];
    const byTime = new Map<number, ChordEvent>();
    notes.forEach((n, i) => {
        const e = byTime.get(n.TimeOffset)
            ?? { time: n.TimeOffset, name: '', midis: [], indices: [], isChord: false, muted: false };
        byTime.set(n.TimeOffset, e);
        e.indices.push(i);
        const chord = chords[n.ChordID ?? -1];
        e.name ||= chord?.Name ?? '';
        e.muted ||= ((n.Techniques ?? 0) & ESongNoteTechnique.FretHandMute) !== 0;
        const hasString = n.String != null;
        if (!hasString) e.isChord = true;
        const frets: [number, number][] = hasString
            ? [[n.String, n.Fret]]
            : (chord?.Frets ?? []).map((f, s): [number, number] => [s, f]);
        for (const [s, f] of frets) {
            if (f >= 0 && base[s] !== undefined) e.midis.push(base[s] + (offsets[s] ?? 0) + f);
        }
    });
    const events = [...byTime.values()];
    for (const e of events) e.isChord ||= new Set(e.midis).size > 1;
    return events;
}

export interface Peak { midi: number; mag: number }

let twiddles: { cos: Float64Array; sin: Float64Array } | null = null;

function fft(re: Float64Array, im: Float64Array): void {
    const n = re.length;
    twiddles ??= {
        cos: Float64Array.from({ length: n / 2 }, (_, k) => Math.cos(-2 * Math.PI * k / n)),
        sin: Float64Array.from({ length: n / 2 }, (_, k) => Math.sin(-2 * Math.PI * k / n)),
    };
    for (let i = 1, j = 0; i < n; i++) {
        let bit = n >> 1;
        for (; j & bit; bit >>= 1) j ^= bit;
        j |= bit;
        if (i < j) { const t = re[i]; re[i] = re[j]; re[j] = t; }
    }
    for (let len = 2; len <= n; len <<= 1) {
        const step = n / len;
        for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) {
            const c = twiddles.cos[k * step], s = twiddles.sin[k * step], p = i + k, q = p + len / 2;
            const tr = re[q] * c - im[q] * s, ti = re[q] * s + im[q] * c;
            re[q] = re[p] - tr; im[q] = im[p] - ti; re[p] += tr; im[p] += ti;
        }
    }
}

/** Prominent spectral peaks of one window of raw audio. Empty for near silence. */
export function spectralPeaks(samples: Float32Array, rate: number): Peak[] {
    const len = Math.min(samples.length, CHORD_WINDOW);
    const re = new Float64Array(FFT_SIZE), im = new Float64Array(FFT_SIZE);
    let energy = 0;
    for (let i = 0; i < len; i++) {
        energy += samples[i] * samples[i];
        re[i] = samples[i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / (len - 1)));
    }
    if (Math.sqrt(energy / len) < MIN_RMS) return [];
    fft(re, im);
    const bin = rate / FFT_SIZE, lo = Math.floor(70 / bin), hi = Math.ceil(2000 / bin);
    const mag = Array.from({ length: hi + 1 }, (_, i) => Math.hypot(re[i], im[i]));
    const median = mag.slice(lo, hi).sort((a, b) => a - b)[(hi - lo) >> 1];
    const out: Peak[] = [];
    for (let i = lo; i < hi; i++) {
        if (mag[i] < 4 * median || mag[i] <= mag[i - 1] || mag[i] < mag[i + 1]) continue;
        const d = 0.5 * (mag[i - 1] - mag[i + 1]) / (mag[i - 1] - 2 * mag[i] + mag[i + 1]);
        out.push({ midi: 69 + 12 * Math.log2((i + d) * bin / 440), mag: mag[i] });
    }
    const top = Math.max(0, ...out.map(p => p.mag));
    return out.filter(p => p.mag > top * 0.03);
}

/** Share of chord notes found, times the share of peak energy those notes explain. 0 to 1. */
export function chordScore(peaks: readonly Peak[], midis: readonly number[]): number {
    if (!midis.length) return 0;
    const found = (m: number) => peaks.some(p => Math.abs(p.midi - m) <= PITCH_TOL);
    const coverage = midis.filter(m => HARMONICS.filter(h => found(m + h)).length >= 2).length / midis.length;
    let all = 0, explained = 0;
    for (const p of peaks) {
        all += Math.sqrt(p.mag);
        if (midis.some(m => HARMONICS.some(h => Math.abs(p.midi - m - h) <= PITCH_TOL))) explained += Math.sqrt(p.mag);
    }
    return all ? coverage * explained / all : 0;
}

export function chordPasses(peaks: readonly Peak[], midis: readonly number[]): boolean {
    const threshold = new Set(midis.map(m => m % 12)).size <= 2 ? POWER_THRESHOLD : THRESHOLD;
    return chordScore(peaks, midis) >= threshold;
}

export interface RecentAudio { samples: Float32Array; rate: number }

/** Writes hit or miss for chord events. Single notes belong to NoteScorer. */
export class ChordScorer {
    private readonly events: ChordEvent[];
    private readonly notesDetected: Int8Array;
    private readonly grace: () => number | null;
    private readonly chordIndices: Set<number>;
    private checked = new Map<ChordEvent, number>();

    constructor(events: readonly ChordEvent[], notesDetected: Int8Array, grace: () => number | null) {
        this.events = events.filter(e => e.isChord);
        this.chordIndices = new Set(this.events.flatMap(e => e.indices));
        this.notesDetected = notesDetected;
        this.grace = grace;
    }

    /** For NoteScorer's skip option. */
    owns = (index: number): boolean => this.chordIndices.has(index);

    /** Call while playing. `audio` returns the latest CHORD_WINDOW raw samples. */
    tick(sec: number, playbackRate: number, audio: () => RecentAudio | null): void {
        const grace = this.grace();
        let peaks: Peak[] | null = null;
        for (const e of this.events) {
            if (sec < e.time + CHORD_CHECKS[0] * playbackRate) break;
            // Muted strums have no pitch to check, so they stay unscored.
            if (this.notesDetected[e.indices[0]] !== 0 || e.muted || !e.midis.length) continue;
            if (grace !== null && e.time < grace) continue;
            const done = this.checked.get(e) ?? 0;
            if (done >= CHORD_CHECKS.length || sec < e.time + CHORD_CHECKS[done] * playbackRate) continue;
            // A long-passed event (seek ahead) has no audio worth checking.
            const stale = sec > e.time + (CHORD_CHECKS[CHORD_CHECKS.length - 1] + 0.3) * playbackRate;
            if (!stale && !peaks) {
                const a = audio();
                if (!a) return;
                peaks = spectralPeaks(a.samples, a.rate);
            }
            const hit = !stale && chordPasses(peaks!, e.midis);
            this.checked.set(e, done + 1);
            if (hit) this.mark(e, 1);
            else if (stale || done + 1 >= CHORD_CHECKS.length) this.mark(e, -1);
        }
    }

    reset(): void {
        this.checked.clear();
        for (const i of this.chordIndices) this.notesDetected[i] = 0;
    }

    private mark(e: ChordEvent, value: 1 | -1): void {
        for (const i of e.indices) this.notesDetected[i] = value;
    }
}
