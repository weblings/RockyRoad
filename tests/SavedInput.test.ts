import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { loadSettings, saveSettings, loadSavedInput, saveSavedInput } from '../src/shared/Settings';

const store = new Map<string, string>();
(globalThis as any).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
};
beforeEach(() => store.clear());

test('default is none for every instrument, with no stored settings', () => {
    assert.equal(loadSavedInput('Keys'), 'none');
    assert.deepEqual(loadSettings().savedInput, {});
});

test('round trip is kept per instrument', () => {
    saveSavedInput('Keys', 'midi');
    saveSavedInput('LeadGuitar', 'mic');
    assert.equal(loadSavedInput('Keys'), 'midi');
    assert.equal(loadSavedInput('LeadGuitar'), 'mic');
    assert.equal(loadSavedInput('RhythmGuitar'), 'none');
    assert.equal(loadSavedInput('BassGuitar'), 'none');
});

test('saving an input leaves other settings alone', () => {
    const s = loadSettings();
    s.inputGain = 4;
    s.lastInstrumentType = 'Keys';
    saveSettings(s);
    saveSavedInput('Keys', 'mic');
    const after = loadSettings();
    assert.equal(after.inputGain, 4);
    assert.equal(after.lastInstrumentType, 'Keys');
});

test('older blobs without the field and hand-edited values fall back to none', () => {
    store.set('chartplayer-settings', JSON.stringify({ inputGain: 2 }));
    assert.equal(loadSavedInput('Keys'), 'none');
    store.set('chartplayer-settings', JSON.stringify({ savedInput: { Keys: 'banana', LeadGuitar: 'midi', BassGuitar: 'mic' } }));
    assert.equal(loadSavedInput('Keys'), 'none');
    assert.equal(loadSavedInput('LeadGuitar'), 'none');
    assert.equal(loadSavedInput('BassGuitar'), 'mic');
    store.set('chartplayer-settings', JSON.stringify({ savedInput: 'x' }));
    assert.deepEqual(loadSettings().savedInput, {});
});

test('loaded defaults are not shared between calls', () => {
    loadSettings().savedInput.Keys = 'midi';
    assert.deepEqual(loadSettings().savedInput, {});
});
