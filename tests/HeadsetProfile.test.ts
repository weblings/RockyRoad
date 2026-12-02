import { test } from 'node:test';
import assert from 'node:assert/strict';
import { headsetProfile } from '../src/shared/HeadsetProfile';
import { isBuiltInMic } from '../src/shared/MicLabel';

const QUEST_UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 OculusBrowser/35.0 Mobile VR Safari/537.36';
const OTHER_UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 PicoBrowser/4.0 VR Safari/537.36';

test('Quest and Horizon OS carry the full profile', () => {
    for (const ua of [QUEST_UA, 'Meta Quest 3']) {
        const p = headsetProfile(ua);
        assert.equal(p.quest, true);
        assert.deepEqual(p.builtInRouteLabels, ['default', 'speakerphone', 'headset earpiece']);
        assert.ok(p.builtInRouteLabels.every(isBuiltInMic));
        assert.equal(p.requirements?.title, 'Needs both:');
        assert.equal(p.headsetWarning?.stepsTitle, 'Mic not listed?');
        assert.equal(p.bluetoothReminder?.title, 'Bluetooth Audio Reminder');
        assert.equal(p.autoSelectExternal, true);
    }
});

test('any other headset gets the plain headset microphone card only', () => {
    for (const ua of [OTHER_UA, '']) {
        const p = headsetProfile(ua);
        assert.equal(p.quest, false);
        assert.deepEqual(p.builtInRouteLabels, []);
        assert.equal(p.requirements, null);
        assert.equal(p.headsetWarning, null);
        assert.equal(p.bluetoothReminder, null);
        assert.equal(p.autoSelectExternal, false);
    }
});
