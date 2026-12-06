# XR Setup MIDI cards and checklist

Id: 2026-12-02-xr-setup-midi
Status: built on `feat/MIDI_IO`, bead RockyRoad-cfr.9 still open. Typecheck, `npm test` and the uikitml compile pass. Not run in the emulator or on a headset (see [[2026-12-02-xr-setup-mic]]), so fit and every MIDI frame still need a Quest pass.

Part of epic RockyRoad-cfr ([[keyboard-midi-xr-flow]]). Also covers RockyRoad-lha.

- Input now offers MIDI for Keys. `XRSetupScene` subscribes to `midiSource` and polls the `midi` permission once a second, like the desktop screen.
- Cards: prompt (Exit VR calls `midiSource.request()`, which ends the session), blocked (Exit VR, then the flat page toast with the unblock steps), unsupported, and the connect, press and done checklist.
- `MicPermission.ts` toast is now parameterised, with `showMidiSiteBlockedToast` for denied MIDI (the lha guidance).
- Checklist copy and states come from the shared `cardCopy`. Rings are divs and done uses `tuner-check.svg`.
- Leaving Setup releases `midiSource`. Hand-off to the active scene belongs to RockyRoad-n6k.
