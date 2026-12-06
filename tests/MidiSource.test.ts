import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MidiSource, type MidiHost, type MidiStatus } from '../src/shared/MidiSource';

const flush = () => new Promise(r => setImmediate(r));

class FakeInput {
    onmidimessage: ((e: MIDIMessageEvent) => void) | null = null;
    state = 'connected';
    constructor(public id: string, public name: string) {}
    send(...data: number[]) { this.onmidimessage?.({ data: new Uint8Array(data), timeStamp: 5 } as MIDIMessageEvent); }
}

function fakeAccess(inputs: FakeInput[] = []) {
    const map = new Map(inputs.map(i => [i.id, i]));
    const access = { inputs: map, onstatechange: null as (() => void) | null };
    return {
        access: access as unknown as MIDIAccess,
        plug(i: FakeInput) { map.set(i.id, i); access.onstatechange?.(); },
        unplug(id: string) { map.delete(id); access.onstatechange?.(); },
    };
}

function fakeHost(perm: string | Error, request?: () => Promise<MIDIAccess>) {
    const calls = { query: 0, request: 0 };
    const host = {
        permissions: { async query() { calls.query++; if (perm instanceof Error) throw perm; return { state: perm }; } },
        ...(request ? { requestMIDIAccess: () => { calls.request++; return request(); } } : {}),
    } as MidiHost;
    return { host, calls };
}

function track(src: MidiSource) {
    const seen: MidiStatus[] = [];
    src.subscribe(s => seen.push(s));
    return seen;
}

test('reports unsupported without requestMIDIAccess', async () => {
    const { host, calls } = fakeHost('granted');
    const src = new MidiSource(host);
    await src.refresh();
    assert.equal(src.current.state, 'unsupported');
    assert.equal(calls.query, 0);
});

test('prompt does not request, request() then grants', async () => {
    const f = fakeAccess([new FakeInput('a', 'Keys')]);
    const { host, calls } = fakeHost('prompt', async () => f.access);
    const src = new MidiSource(host);
    await src.refresh();
    assert.equal(src.current.state, 'prompt');
    assert.equal(calls.request, 0);
    await src.request();
    assert.equal(calls.request, 1);
    assert.deepEqual(src.current, { state: 'connected', ports: ['Keys'] });
});

test('denied permission never requests, a NotAllowedError request reports denied', async () => {
    const a = fakeHost('denied', async () => { throw new Error('x'); });
    const s1 = new MidiSource(a.host);
    await s1.refresh();
    assert.equal(s1.current.state, 'denied');
    assert.equal(a.calls.request, 0);

    const b = fakeHost('prompt', async () => { throw new DOMException('no', 'NotAllowedError'); });
    const s2 = new MidiSource(b.host);
    await s2.refresh();
    await s2.request();
    assert.equal(s2.current.state, 'denied');
});

test('granted opens access without a prompt call from refresh twice', async () => {
    const f = fakeAccess();
    const { host, calls } = fakeHost('granted', async () => f.access);
    const src = new MidiSource(host);
    await src.refresh();
    await src.refresh();
    assert.equal(src.current.state, 'no-device');
    assert.equal(calls.request, 1);
});

test('hot-plug add and remove follow statechange', async () => {
    const f = fakeAccess();
    const { host } = fakeHost('granted', async () => f.access);
    const src = new MidiSource(host);
    const seen = track(src);
    await src.refresh();
    f.plug(new FakeInput('a', 'Keys'));
    assert.deepEqual(src.current, { state: 'connected', ports: ['Keys'] });
    f.unplug('a');
    assert.equal(src.current.state, 'no-device');
    assert.deepEqual(seen.map(s => s.state), ['no-device', 'connected', 'no-device']);
});

test('first Note On on any channel moves to first-note, velocity 0 does not', async () => {
    const keys = new FakeInput('a', 'Keys');
    const f = fakeAccess([keys]);
    const { host } = fakeHost('granted', async () => f.access);
    const src = new MidiSource(host);
    const notes: number[] = [];
    src.onNote(e => notes.push(e.note));
    await src.refresh();
    keys.send(0x90, 60, 0);
    keys.send(0x80, 60, 64);
    keys.send(0xb0, 64, 127);
    assert.equal(src.current.state, 'connected');
    keys.send(0x93, 62, 90);
    assert.equal(src.current.state, 'first-note');
    assert.deepEqual(notes, [62]);
    f.unplug('a');
    assert.equal(src.current.state, 'no-device');
});

test('unsubscribe stops callbacks', async () => {
    const keys = new FakeInput('a', 'Keys');
    const f = fakeAccess([keys]);
    const { host } = fakeHost('granted', async () => f.access);
    const src = new MidiSource(host);
    let n = 0;
    const off = src.onNote(() => n++);
    await src.refresh();
    keys.send(0x90, 60, 80);
    off();
    keys.send(0x90, 61, 80);
    assert.equal(n, 1);
});

test('release discards a pending request', async () => {
    let resolve!: (a: MIDIAccess) => void;
    const f = fakeAccess([new FakeInput('a', 'Keys')]);
    const { host } = fakeHost('prompt', () => new Promise<MIDIAccess>(r => { resolve = r; }));
    const src = new MidiSource(host);
    await src.refresh();
    const p = src.request();
    src.release();
    resolve(f.access);
    await p;
    await flush();
    assert.equal(src.current.state, 'unknown');
    assert.equal(f.access.onstatechange, null);
});

test('held tracks note on and off, clears on unplug and release', async () => {
    const input = new FakeInput('a', 'Keys');
    const f = fakeAccess([input]);
    const src = new MidiSource(fakeHost('granted', async () => f.access).host);
    await src.refresh();
    input.send(0x90, 60, 90);
    input.send(0x90, 64, 90);
    assert.deepEqual([...src.held].sort(), [60, 64]);
    input.send(0x80, 60, 0);
    input.send(0x90, 64, 0);
    assert.equal(src.held.size, 0);
    input.send(0x90, 67, 80);
    f.unplug('a');
    assert.equal(src.held.size, 0);
    f.plug(input);
    input.send(0x90, 72, 80);
    src.release();
    assert.equal(src.held.size, 0);
});
