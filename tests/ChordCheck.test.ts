import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHORD_WINDOW, ChordScorer, chordEvents, chordPasses, spectralPeaks } from '../src/shared/ChordCheck';

const RATE = 48000;
const EM = [40, 47, 52, 55, 59, 64];
const STANDARD = [0, 0, 0, 0, 0, 0];

function strum(midis: number[]): Float32Array {
    const x = new Float32Array(CHORD_WINDOW);
    for (const m of midis) {
        const f = 440 * 2 ** ((m - 69) / 12);
        for (let i = 0; i < x.length; i++) for (let h = 1; h <= 4; h++) x[i] += 0.03 / h * Math.sin(2 * Math.PI * f * h * i / RATE);
    }
    return x;
}

const chartChord = () => chordEvents(
    [{ TimeOffset: 1, ChordID: 0 } as any],
    [{ Name: 'Em', Frets: [0, 2, 2, 0, 0, 0], Fingers: [] }], STANDARD,
);

test('a chord with no String gets its pitches from the definition', () => {
    const [e] = chartChord();
    assert.deepEqual(e.midis, EM);
    assert.equal(e.isChord, true);
});

test('the played chord passes, a different one and silence do not', () => {
    const peaks = spectralPeaks(strum(EM), RATE);
    assert.equal(chordPasses(peaks, EM), true);
    assert.equal(chordPasses(peaks, [50, 57, 62, 66]), false);
    assert.equal(chordPasses(spectralPeaks(new Float32Array(CHORD_WINDOW), RATE), EM), false);
});

test('scorer waits for the audio, then marks hit or miss and resets', () => {
    for (const [played, expected] of [[EM, 1], [[50, 57, 62, 66], -1]] as const) {
        const detected = new Int8Array(1);
        const scorer = new ChordScorer(chartChord(), detected, () => null);
        const audio = () => ({ samples: strum([...played]), rate: RATE });
        scorer.tick(1.2, 1, audio);
        assert.equal(detected[0], 0);
        scorer.tick(1.4, 1, audio);
        scorer.tick(1.52, 1, audio);
        assert.equal(detected[0], expected);
        scorer.reset();
        assert.equal(detected[0], 0);
    }
});
