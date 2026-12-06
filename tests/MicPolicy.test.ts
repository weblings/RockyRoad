import { test } from 'node:test';
import assert from 'node:assert/strict';
import { headsetProfile } from '../src/shared/HeadsetProfile';
import {
    inputSignature, micOpenTimeoutMs, openFailureState, openHangState, reconcileInputs,
    recheckedState, requestFailureState, requestHangState, startsAtPrompt,
} from '../src/shared/MicPolicy';

const quest = headsetProfile('OculusBrowser/35.0');
const other = headsetProfile('PicoBrowser/4.0');
const dev = (deviceId: string, label: string, kind = 'audioinput') => ({ kind, deviceId, label });
const builtIn = [dev('default', 'Default'), dev('a1', 'Speakerphone'), dev('a2', 'Headset Earpiece')];
const usb = dev('u1', 'USB Mic (046d:0825)');

test('signature lists audio inputs only', () => {
    assert.equal(inputSignature([dev('a', 'x'), dev('v', 'cam', 'videoinput'), dev('b', 'y')]), 'a|b');
});

test('list drops the default alias and shortens labels', () => {
    const r = reconcileInputs([...builtIn, usb], { id: undefined, userPicked: true }, quest);
    assert.deepEqual(r.inputs.map(i => i.label), ['Speakerphone', 'Headset Earpiece', 'USB Mic']);
    assert.equal(r.action, 'refresh');
});

test('Quest auto-selects an external input before opening', () => {
    const r = reconcileInputs([...builtIn, usb], { id: undefined, userPicked: false }, quest);
    assert.equal(r.activeId, 'u1');
    assert.equal(r.action, 'select');
});

test('a user pick is never overridden', () => {
    const r = reconcileInputs([...builtIn, usb], { id: undefined, userPicked: true }, quest);
    assert.equal(r.activeId, undefined);
});

test('non-Quest profiles never auto-select', () => {
    const r = reconcileInputs([...builtIn, usb], { id: undefined, userPicked: false }, other);
    assert.equal(r.action, 'refresh');
});

test('built-in routes alone are not external', () => {
    assert.equal(reconcileInputs(builtIn, { id: undefined, userPicked: false }, quest).action, 'refresh');
});

test('unplugging the active input falls back to default and reopens', () => {
    const r = reconcileInputs(builtIn, { id: 'u1', userPicked: true }, quest);
    assert.deepEqual([r.lost, r.activeId, r.userPicked, r.action], [true, undefined, false, 'restart']);
});

test('unplugging falls to another external input when one is left', () => {
    const r = reconcileInputs([...builtIn, dev('u2', 'Other Mic')], { id: 'u1', userPicked: true }, quest);
    assert.deepEqual([r.activeId, r.action], ['u2', 'select']);
});

test('hang and failure verdicts', () => {
    assert.equal(openHangState('granted'), 'appBlocked');
    assert.equal(openHangState('prompt'), 'prompt');
    assert.equal(openHangState(null), 'prompt');
    assert.equal(openFailureState('denied'), 'siteBlocked');
    assert.equal(openFailureState('granted'), 'appBlocked');
    assert.equal(requestHangState('granted'), 'appBlocked');
    assert.equal(requestHangState('denied'), 'siteBlocked');
    assert.equal(requestHangState('prompt'), null);
    assert.equal(requestFailureState('denied'), 'siteBlocked');
    assert.equal(requestFailureState('prompt'), 'prompt');
    assert.equal(requestFailureState('granted'), 'appBlocked');
    assert.equal(startsAtPrompt('prompt'), true);
    assert.equal(startsAtPrompt('granted'), false);
});

test('open timeout is 500 ms first and 3 s after the first open', () => {
    assert.equal(micOpenTimeoutMs(false), 500);
    assert.equal(micOpenTimeoutMs(true), 3000);
});

test('recheck follows the site permission and re-grant restarts', () => {
    assert.equal(recheckedState('siteBlocked', 'granted'), 'waiting');
    assert.equal(recheckedState('prompt', 'granted'), 'waiting');
    assert.equal(recheckedState('siteBlocked', 'prompt'), 'prompt');
    assert.equal(recheckedState('prompt', 'denied'), 'siteBlocked');
    assert.equal(recheckedState('prompt', 'prompt'), null);
    assert.equal(recheckedState('appBlocked', 'granted'), null);
    assert.equal(recheckedState('ready', 'denied'), null);
});
