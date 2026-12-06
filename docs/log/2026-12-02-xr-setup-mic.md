# XR Setup Mic card, permission cards and Quest-only cards

Id: 2026-12-02-xr-setup-mic
Status: paused 2026-12-02 on `feat/MIDI_IO`, bead RockyRoad-cfr.8 still open. Typecheck and `npm test` pass. Not yet run in the dev emulator or on a headset, which the bead needs for fit and for reaching every mic frame. Resume by entering XR, opening Setup on a Keys and a guitar part, and screenshotting each card state (the emulator was not enterable from the agent session).

Part of epic RockyRoad-cfr ([[keyboard-midi-xr-flow]]). Builds on [[2026-12-02-xr-setup-panel]] and [[2026-12-02-xr-mic-extraction]]. MIDI cards are RockyRoad-cfr.9.

- Input now offers None and Mic. `XRSetupScene` polls the mic permission once a second and opens `micSource` only after `granted`. A prompt or blocked state never acquires.
- Cards: prompt and site blocked (Exit VR, which requests or ends the session), app blocked (`XR_MIC_APP_BLOCKED`, granted site but Browser toggle off), ready (device dropdown, level meter, Gain, and Tune for parts with `tuningOffsets`).
- Quest profile only: requirements card (first Mic entry per page session, only once the mic is ready, so a permission card is never hidden behind it), headset warning with the (i) steps modal, and the Bluetooth reminder modal on the first Play with an external mic. Other headsets show the plain mic card.
- The headset warning replaces the Gain row and Tune, as in the mock.
- Play from Setup with an app-blocked mic opens Fix or Skip, like the permission states.
- Leaving Setup (`hide`) releases the mic. Hand-off to the active scene belongs to RockyRoad-n6k.
- Lesson filed in `docs/lessons/engine/dev-environment.md` (the agent cannot enter the emulator XR session).
- Tune still opens the full-screen tuner. The modal over Setup is RockyRoad-cfr.10, which also drops the tuner's own cards and pages.
