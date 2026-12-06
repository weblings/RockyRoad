import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MIC_MAX_RESTARTS, MIC_MUTED_LIMIT_MS, MicTrackWatch, MonoPlayScoring } from '../src/shared/MonoPlayScoring';

const a440 = () => ({ frequency: 440, clarity: 1, rms: 0.1 });

function setup() {
    const time = { currentSecond: 0, isPlaying: true };
    const notesDetected = new Int8Array(2);
    let resets = 0;
    const scoring = new MonoPlayScoring({
        targets: [{ time: 0.5, midi: 69 }, { time: 1, midi: 69 }],
        notesDetected, time, grace: () => null, onReset: () => { resets++; notesDetected.fill(0); },
    });
    const at = (sec: number, detect: () => ReturnType<typeof a440> | null = () => null) => {
        time.currentSecond = sec;
        scoring.tick(detect);
    };
    return { time, notesDetected, at, resets: () => resets };
}

test('marks a played note hit and an unplayed one missed', () => {
    const s = setup();
    s.at(0.5, a440);
    s.at(0.9);
    s.at(1.2);
    assert.deepEqual([...s.notesDetected], [1, -1]);
});

test('a seek back clears results, even while paused', () => {
    const s = setup();
    s.at(0.5, a440);
    s.time.isPlaying = false;
    s.at(0);
    assert.equal(s.resets(), 1);
    assert.deepEqual([...s.notesDetected], [0, 0]);
});

test('nothing is scored while paused', () => {
    const s = setup();
    s.time.isPlaying = false;
    s.at(0.5, a440);
    assert.deepEqual([...s.notesDetected], [0, 0]);
});

test('mic watch restarts an ended or long-muted track, then gives up', () => {
    const w = new MicTrackWatch();
    const muted = { readyState: 'live', muted: true };
    assert.equal(w.check(muted, 0), 'wait');
    assert.equal(w.check(muted, MIC_MUTED_LIMIT_MS), 'restart');
    const ended = { readyState: 'ended', muted: false };
    for (let i = 1; i < MIC_MAX_RESTARTS; i++) assert.equal(w.check(ended, 0), 'restart');
    assert.equal(w.check(ended, 0), 'failed');
});
