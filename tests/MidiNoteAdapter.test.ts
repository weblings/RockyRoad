import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MidiScoring, MIDI_LATENCY } from '../src/shared/MidiNoteAdapter';
import type { TimeSource } from '../src/shared/NoteTimeMapper';

const lat = MIDI_LATENCY.input + MIDI_LATENCY.delivery + MIDI_LATENCY.output;

function setup(over: Partial<TimeSource> = {}) {
    const time = { isPlaying: true, currentSecond: 10, playbackRate: 1, ...over };
    // Chord at 10.0 (60, 64) and a single note at 11.0.
    const targets = [{ time: 10, midi: 60 }, { time: 10, midi: 64 }, { time: 11, midi: 67 }];
    const notesDetected = new Int8Array(3);
    return { time, notesDetected, scoring: new MidiScoring({ targets, notesDetected, time }) };
}

test('exact pitch inside the window is a hit, chords score per note', () => {
    const { time, notesDetected, scoring } = setup({ currentSecond: 10 + lat });
    scoring.noteOn(60);
    scoring.noteOn(64);
    assert.deepEqual([...notesDetected], [1, 1, 0]);
    assert.ok(time.isPlaying);
});

test('wrong pitch or octave does not hit', () => {
    const { notesDetected, scoring } = setup({ currentSecond: 10 + lat });
    scoring.noteOn(61);
    scoring.noteOn(72);
    assert.deepEqual([...notesDetected], [0, 0, 0]);
});

test('sweep marks unplayed notes as misses after the window', () => {
    const { time, notesDetected, scoring } = setup({ currentSecond: 10 + lat });
    scoring.noteOn(60);
    time.currentSecond = 10.5;
    scoring.sweep();
    assert.deepEqual([...notesDetected], [1, -1, 0]);
});

test('note ons while paused are ignored, reset clears results', () => {
    const { time, notesDetected, scoring } = setup({ isPlaying: false, currentSecond: 10 + lat });
    scoring.noteOn(60);
    assert.deepEqual([...notesDetected], [0, 0, 0]);
    time.isPlaying = true;
    scoring.noteOn(60);
    assert.equal(notesDetected[0], 1);
    scoring.reset();
    assert.deepEqual([...notesDetected], [0, 0, 0]);
});
