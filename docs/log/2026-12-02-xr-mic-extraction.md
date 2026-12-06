# XR mic extraction onto the shared policy and MicSource

Id: 2026-12-02-xr-mic-extraction
Status: done 2026-12-02 on `feat/MIDI_IO`, bead RockyRoad-cfr.6 closed. Typecheck and `npm test` pass (76). Not yet run on a Quest, so the prompt, siteBlocked, appBlocked, USB select, unplug and re-grant flows still need that regression pass before the XR Setup cards (RockyRoad-cfr.8) build on it.

Part of epic RockyRoad-cfr ([[keyboard-midi-xr-flow]]). Widens RockyRoad-3i2.

- `src/shared/MicPolicy.ts` (pure, tested in `tests/MicPolicy.test.ts`): input list filtering, external auto-select, unplug fallback, the 500 ms and 3 s open timeouts, the poll and recheck intervals, and the state each hang, failure and permission recheck maps to.
- `MicSource.setDetection({ minRms, minHz })` carries the options XR passed to `PitchDetector.create`. `lastError` keeps the open-failure log's error name and message.
- `XRTunerScene` opens through `micSource.setDevice` and releases it on hide, which also resets the detection options. Timers, `devicechange` and the 1 s poll stay in the scene and call the policy for every decision. The inline Quest user agent test is now `isQuestUserAgent`.
- Behavior change: auto-select follows `HeadsetProfile.autoSelectExternal`, so non-Quest headsets no longer auto-select an external mic. XR did before. The weak-mic warning and Bluetooth reminder still use `isBuiltInMic` on every headset until RockyRoad-cfr.8 replaces them.
- `appBlocked` stays in XR, outside the shared Setup model.
- Lessons filed in `docs/lessons/engineering-hygiene.md`.
