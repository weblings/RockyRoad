import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setupCardState, inputReady, songPlay, setupPlay, allowedInputs, type SetupInputs, type SetupCardState } from '../src/shared/SetupModel';
import { cardCopy, notReadyCopy } from '../src/shared/SetupCopy';
import { ICON_MARKER, RECOVERY_STEPS } from '../src/shared/PermissionState';

const base: SetupInputs = { input: 'none', permission: null, midiSupported: true, micStreamOpen: false, midiPortCount: 0, firstNoteSeen: false };
const mk = (o: Partial<SetupInputs>): SetupInputs => ({ ...base, ...o });

const CASES: Array<[SetupCardState, SetupInputs]> = [
    ['none', mk({ input: 'none', permission: 'denied' })],
    ['checking', mk({ input: 'mic', permission: null })],
    ['checking', mk({ input: 'midi', permission: null })],
    ['micPrompt', mk({ input: 'mic', permission: 'prompt' })],
    ['micBlocked', mk({ input: 'mic', permission: 'denied' })],
    ['micReady', mk({ input: 'mic', permission: 'granted' })],
    ['midiUnsupported', mk({ input: 'midi', midiSupported: false, permission: 'granted' })],
    ['midiPrompt', mk({ input: 'midi', permission: 'prompt' })],
    ['midiBlocked', mk({ input: 'midi', permission: 'denied' })],
    ['midiConnect', mk({ input: 'midi', permission: 'granted', midiPortCount: 0 })],
    ['midiConnect', mk({ input: 'midi', permission: 'granted', midiPortCount: 0, firstNoteSeen: true })],
    ['midiPress', mk({ input: 'midi', permission: 'granted', midiPortCount: 1 })],
    ['midiDone', mk({ input: 'midi', permission: 'granted', midiPortCount: 1, firstNoteSeen: true })],
];

test('every card state is reached from its inputs', () => {
    for (const [want, inputs] of CASES) assert.equal(setupCardState(inputs), want, JSON.stringify(inputs));
    assert.deepEqual(new Set(CASES.map(c => c[0])).size, 11);
});

test('mic ignores MIDI support and ports', () => {
    assert.equal(setupCardState(mk({ input: 'mic', permission: 'granted', midiSupported: false })), 'micReady');
});

test('ready: open mic stream or first key press only', () => {
    assert.equal(inputReady('micReady', true), true);
    assert.equal(inputReady('micReady', false), false);
    assert.equal(inputReady('midiDone', false), true);
    for (const s of ['none', 'checking', 'micPrompt', 'micBlocked', 'midiUnsupported', 'midiPrompt', 'midiBlocked', 'midiConnect', 'midiPress'] as const) {
        assert.equal(inputReady(s, true), false, s);
    }
});

test('song Play never asks and shows hit visuals only for a ready input', () => {
    assert.equal(songPlay(mk({ input: 'none' })).hitVisuals, false);
    assert.equal(songPlay(mk({ input: 'mic', permission: 'granted', micStreamOpen: true })).hitVisuals, true);
    assert.equal(songPlay(mk({ input: 'mic', permission: 'denied' })).hitVisuals, false);
    assert.equal(songPlay(mk({ input: 'midi', permission: 'granted', midiPortCount: 1 })).hitVisuals, false);
    assert.equal(songPlay(mk({ input: 'midi', permission: 'granted', midiPortCount: 1, firstNoteSeen: true })).hitVisuals, true);
});

test('Setup Play opens Fix or Skip for permission, no keyboard and no key press', () => {
    const fix = (o: Partial<SetupInputs>) => setupPlay(mk(o));
    assert.deepEqual(fix({ input: 'mic', permission: 'prompt' }), { action: 'fixOrSkip', name: 'Mic' });
    assert.deepEqual(fix({ input: 'mic', permission: 'denied' }), { action: 'fixOrSkip', name: 'Mic' });
    assert.deepEqual(fix({ input: 'midi', permission: 'prompt' }), { action: 'fixOrSkip', name: 'MIDI' });
    assert.deepEqual(fix({ input: 'midi', permission: 'denied' }), { action: 'fixOrSkip', name: 'MIDI' });
    assert.deepEqual(fix({ input: 'midi', permission: 'granted' }), { action: 'fixOrSkip', name: 'MIDI' });
    assert.deepEqual(fix({ input: 'midi', permission: 'granted', midiPortCount: 1 }), { action: 'fixOrSkip', name: 'MIDI' });
});

test('Setup Play plays for None, a ready input, a mic still opening, checking and unsupported MIDI', () => {
    assert.deepEqual(setupPlay(mk({ input: 'none' })), { action: 'play', plan: { hitVisuals: false } });
    assert.deepEqual(setupPlay(mk({ input: 'mic', permission: 'granted', micStreamOpen: true })), { action: 'play', plan: { hitVisuals: true } });
    assert.deepEqual(setupPlay(mk({ input: 'mic', permission: 'granted' })), { action: 'play', plan: { hitVisuals: false } });
    assert.deepEqual(setupPlay(mk({ input: 'mic', permission: null })), { action: 'play', plan: { hitVisuals: false } });
    assert.deepEqual(setupPlay(mk({ input: 'midi', midiSupported: false })), { action: 'play', plan: { hitVisuals: false } });
    assert.deepEqual(setupPlay(mk({ input: 'midi', permission: 'granted', midiPortCount: 1, firstNoteSeen: true })), { action: 'play', plan: { hitVisuals: true } });
});

test('only Keys offers MIDI', () => {
    assert.deepEqual(allowedInputs('Keys'), ['none', 'mic', 'midi']);
    for (const t of ['LeadGuitar', 'RhythmGuitar', 'BassGuitar']) assert.deepEqual(allowedInputs(t), ['none', 'mic']);
});

test('copy: desktop Request versus XR Exit VR', () => {
    assert.equal(cardCopy('micPrompt', 'desktop').button, 'Request mic');
    assert.equal(cardCopy('midiPrompt', 'desktop').button, 'Request MIDI');
    assert.equal(cardCopy('micPrompt', 'xr').button, 'Exit VR');
    assert.equal(cardCopy('midiPrompt', 'xr').title, 'MIDI permission needed');
    assert.equal(cardCopy('micBlocked', 'xr').button, 'Exit VR');
    assert.equal(cardCopy('midiBlocked', 'desktop').button, null);
});

test('copy: blocked steps come from the recovery table', () => {
    assert.deepEqual(cardCopy('micBlocked', 'desktop').steps, RECOVERY_STEPS.desktop.microphone);
    assert.deepEqual(cardCopy('micBlocked', 'desktop').lines, RECOVERY_STEPS.desktop.microphone);
    assert.ok(cardCopy('micBlocked', 'desktop').lines[0].includes(ICON_MARKER));
    assert.deepEqual(cardCopy('midiBlocked', 'xr').steps, RECOVERY_STEPS.quest.midi);
    assert.equal(cardCopy('midiBlocked', 'xr').title, 'MIDI blocked for this site');
});

test('copy: none, unsupported, checklist and modal', () => {
    assert.equal(cardCopy('none', 'xr').title, 'Scoring is disabled');
    assert.equal(cardCopy('midiUnsupported', 'desktop').lines[0], 'Use Chrome or Edge.');
    const marks = (s: 'midiConnect' | 'midiPress' | 'midiDone') => cardCopy(s, 'xr').checklist.map(r => r.mark);
    assert.deepEqual(marks('midiConnect'), ['current', 'todo']);
    assert.deepEqual(marks('midiPress'), ['done', 'current']);
    assert.deepEqual(marks('midiDone'), ['done', 'done']);
    assert.equal(cardCopy('midiConnect', 'desktop').lines[0], 'Needs a MIDI keyboard and USB-C cable.');
    assert.deepEqual(cardCopy('midiPress', 'desktop').lines, []);
    assert.equal(cardCopy('micReady', 'xr').title, '');
    assert.deepEqual(notReadyCopy('Mic'), { title: 'Mic isn\u2019t ready', line: 'Skip scoring?', fix: 'Fix', skip: 'Skip' });
});
