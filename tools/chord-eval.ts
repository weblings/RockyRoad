// Scores a ?debug=chord-frames recording: mono detector vs a prototype harmonic chord check.
// Usage: npx tsx tools/chord-eval.ts [.debug/<session>.jsonl ...]   (default: every chord run)
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { autocorrelate } from '../src/shared/PitchDetector';
import { CHORD_CHECKS, CHORD_WINDOW, chordPasses, chordScore, spectralPeaks, type ChordEvent } from '../src/shared/ChordCheck';

const WINDOW = 16384;      // about 0.34 s at 48 kHz
const ONSET_SKIP = 0.08;   // skip the pick attack
const PEAK_RATIO = 6;      // harmonic must stand this far above the median level
const PASS_FRACTION = 0.7; // share of chord notes that must be present

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

function magnitude(x: Float32Array, f: number, rate: number): number {
    const c = 2 * Math.cos(2 * Math.PI * f / rate);
    let a = 0, b = 0;
    for (let i = 0; i < x.length; i++) { const s = x[i] + c * a - b; b = a; a = s; }
    return Math.sqrt(Math.max(0, a * a + b * b - c * a * b));
}

/** Fraction of chord notes with at least two of their first four harmonics standing out. */
function presence(x: Float32Array, rate: number, midis: number[], floor: number): number {
    const present = midis.filter(m => {
        let peaks = 0;
        for (let h = 1; h <= 4; h++) {
            let best = 0;
            for (let cents = -40; cents <= 40; cents += 10) {
                best = Math.max(best, magnitude(x, hz(m) * h * 2 ** (cents / 1200), rate));
            }
            if (best > PEAK_RATIO * floor) peaks++;
        }
        return peaks >= 2;
    });
    return present.length / midis.length;
}

function monoHit(raw: Float32Array, rate: number, midis: number[]): boolean {
    for (let at = 0; at + 8192 <= raw.length; at += 800) {
        const r = autocorrelate(raw.subarray(at, at + 8192), rate, 0.001, 70);
        if (!r) continue;
        const heard = 69 + 12 * Math.log2(r.frequency / 440);
        if (midis.some(m => Math.abs(heard - m - 12 * Math.max(-1, Math.min(1, Math.round((heard - m) / 12)))) <= 0.5)) return true;
    }
    return false;
}

const files = process.argv.slice(2).length ? process.argv.slice(2)
    : readdirSync('.debug').filter(f => f.endsWith('.jsonl')).map(f => `.debug/${f}`);

for (const file of files) {
    const lines = readFileSync(file, 'utf8').split('\n').flatMap(l => { try { return [JSON.parse(l)]; } catch { return []; } });
    const starts = lines.flatMap((l, i) => l.event === 'chord-run-start' ? [i] : []);
    for (const [n, from] of starts.entries()) evaluate(file, lines.slice(from, starts[n + 1]), n === starts.length - 1);
}

function evaluate(file: string, lines: any[], last: boolean): void {
    const start = lines[0];
    // Older recordings shared one WAV name, so it only holds the last take.
    const wav = file.replace(/\.jsonl$/, `-${start.audio ?? 'chords'}.wav`);
    if ((!start.audio && !last) || !existsSync(wav)) return;

    const buf = readFileSync(wav);
    const pcm = Float32Array.from({ length: (buf.length - 44) >> 1 }, (_, i) => buf.readInt16LE(44 + i * 2) / 32768);
    const rate: number = start.rate;
    const syncs = lines.filter(l => l.event === 'chord-sync' && l.playing);
    const events: ChordEvent[] = start.events;
    const all = events.map(e => e.midis);

    let tuned = 0, tunedWrong = 0, tested = 0, mono = 0, chord = 0, wrong = 0, monoWrong = 0, wrongTotal = 0, rmsSum = 0;
    const rows: string[] = [];
    for (const e of events) {
        // Latest sync near the event, so a replay after a rollback wins.
        const s = syncs.filter(y => Math.abs(y.sec - e.time) < 0.5).at(-1);
        if (!s || e.midis.length < 2) continue;
        // Song seconds per real second, so slowed playback lines up too.
        const prev = syncs[syncs.indexOf(s) - 1];
        const slope = prev && s.samples > prev.samples ? (s.sec - prev.sec) * rate / (s.samples - prev.samples) : 1;
        const speed = slope > 0.1 && slope < 2.5 ? slope : 1;
        const at = Math.round(s.samples + ((e.time - s.sec) / speed + ONSET_SKIP) * rate);
        if (at < 0 || at + WINDOW > pcm.length) continue;
        const raw = pcm.slice(at, at + WINDOW);
        const x = raw.map((v, i) => v * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / (WINDOW - 1))));
        const levels = Array.from({ length: 200 }, (_, i) => magnitude(x, 60 * (2000 / 60) ** (i / 199), rate)).sort((a, b) => a - b);
        const floor = levels[100] || 1e-9;
        const score = presence(x, rate, e.midis, floor);
        const m = monoHit(raw, rate, e.midis);
        // Controls: the same audio checked against chords that were not asked for.
        const decoys = [e.midis.map(n => n + 1), e.midis.map(n => n + 2),
            ...all.filter(d => d.length > 1 && d.join() !== e.midis.join())];
        for (const d of decoys) { wrongTotal++; if (presence(x, rate, d, floor) >= PASS_FRACTION) wrong++; if (monoHit(raw, rate, d)) monoWrong++; }
        // Same windows the app checks, relative to the first one.
        const windows = CHORD_CHECKS.map(c => at + Math.round((c - CHORD_CHECKS[0]) * rate))
            .map(w => spectralPeaks(pcm.slice(w, w + CHORD_WINDOW), rate));
        const live = (midis: number[]) => windows.some(p => chordPasses(p, midis));
        const t = Math.max(...windows.map(p => chordScore(p, e.midis)));
        const passed = live(e.midis);
        if (passed) tuned++;
        for (const d of decoys) if (live(d)) tunedWrong++;
        // Which chart chord the audio looks most like.
        const closest = events.map(o => ({ name: o.name, score: chordScore(windows[0], o.midis) })).sort((a, b) => b.score - a.score)[0];
        tested++;
        if (m) mono++;
        if (score >= PASS_FRACTION) chord++;
        const rms = Math.sqrt(raw.reduce((a, v) => a + v * v, 0) / raw.length);
        rmsSum += rms;
        rows.push(`  ${e.time.toFixed(1).padStart(5)}s ${(e.name || '?').padEnd(4)} present ${(score * 100).toFixed(0).padStart(3)}%  mono ${m ? 'hit ' : 'miss'}  rms ${rms.toFixed(4)}  tuned ${t.toFixed(2)} ${passed ? 'PASS' : 'fail'}  closest ${closest.name} ${closest.score.toFixed(2)}`);
    }
    const pct = (n: number, d: number) => d ? `${Math.round(100 * n / d)}%` : 'n/a';
    console.log(`\n${file}\nmic: ${start.label}\n${rows.join('\n')}`);
    console.log(`chords ${tested} | mono hit ${pct(mono, tested)} (wrong ${pct(monoWrong, wrongTotal)}) | chord check pass ${pct(chord, tested)} | wrong chords passed ${pct(wrong, wrongTotal)} | tuned pass ${pct(tuned, tested)} (wrong ${pct(tunedWrong, wrongTotal)}) | mean rms ${(rmsSum / (tested || 1)).toFixed(4)}`);
}
