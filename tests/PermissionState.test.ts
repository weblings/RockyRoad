import { test } from 'node:test';
import assert from 'node:assert/strict';
import { permissionState, pollPermission, recoverySteps, RECOVERY_STEPS, ICON_MARKER, type PollTimers } from '../src/shared/PermissionState';

function fakeHost(states: Array<string | Error>) {
    const asked: string[] = [];
    let i = 0;
    return {
        asked,
        host: {
            permissions: {
                async query(d: { name: string }) {
                    asked.push(d.name);
                    const s = states[Math.min(i++, states.length - 1)];
                    if (s instanceof Error) throw s;
                    return { state: s };
                },
            },
        },
    };
}

function fakeTimers() {
    let pending: (() => void) | null = null;
    const delays: number[] = [];
    const timers: PollTimers = {
        setTimeout(fn, ms) { pending = fn; delays.push(ms); return fn; },
        clearTimeout() { pending = null; },
    };
    const fire = async () => { const f = pending; pending = null; f?.(); await new Promise(r => setImmediate(r)); };
    return { timers, delays, fire, hasPending: () => pending !== null };
}

const flush = () => new Promise(r => setImmediate(r));

test('permissionState passes the name and returns the state', async () => {
    const { host, asked } = fakeHost(['prompt']);
    assert.equal(await permissionState('midi', host), 'prompt');
    assert.deepEqual(asked, ['midi']);
});

test('permissionState is null when the query throws or is unavailable', async () => {
    assert.equal(await permissionState('microphone', fakeHost([new Error('x')]).host), null);
    assert.equal(await permissionState('microphone', {}), null);
    assert.equal(await permissionState('microphone', undefined), null);
});

test('poll reports the first reading, then only changes, at 1 s', async () => {
    const { host } = fakeHost(['prompt', 'prompt', 'granted', 'granted']);
    const t = fakeTimers();
    const seen: Array<string | null> = [];
    pollPermission('midi', s => seen.push(s), { host, timers: t.timers });
    await flush();
    await t.fire();
    await t.fire();
    await t.fire();
    assert.deepEqual(seen, ['prompt', 'granted']);
    assert.ok(t.delays.every(d => d === 1000));
});

test('poll reports null when the query fails and recovers after', async () => {
    const { host } = fakeHost([new Error('x'), 'denied']);
    const t = fakeTimers();
    const seen: Array<string | null> = [];
    pollPermission('microphone', s => seen.push(s), { host, timers: t.timers });
    await flush();
    await t.fire();
    assert.deepEqual(seen, [null, 'denied']);
});

test('stop cancels the timer and drops an in-flight result', async () => {
    const { host } = fakeHost(['prompt', 'granted']);
    const t = fakeTimers();
    const seen: Array<string | null> = [];
    const stop = pollPermission('midi', s => seen.push(s), { host, timers: t.timers, intervalMs: 250 });
    await flush();
    assert.equal(t.hasPending(), true);
    assert.equal(t.delays[0], 250);
    stop();
    assert.equal(t.hasPending(), false);
    const late = pollPermission('midi', s => seen.push(s), { host, timers: t.timers });
    late();
    await flush();
    assert.deepEqual(seen, ['prompt']);
});

test('recovery table covers every platform and permission with the icon marker on desktop', () => {
    for (const p of ['desktop', 'quest'] as const) {
        for (const n of ['microphone', 'midi'] as const) assert.ok(RECOVERY_STEPS[p][n].length > 0);
    }
    assert.ok(recoverySteps('desktop', 'microphone')[0].includes(ICON_MARKER));
    assert.ok(recoverySteps('desktop', 'midi')[0].includes(ICON_MARKER));
    assert.equal(recoverySteps('quest', 'microphone')[1], 'Remove this site from Not Allowed');
});
