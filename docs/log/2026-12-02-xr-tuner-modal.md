# XR tuner as a modal over Setup

Id: 2026-12-02-xr-tuner-modal
Status: built on `feat/MIDI_IO`, bead RockyRoad-cfr.10 still open. Typecheck, `npm test` and the uikitml compile pass. Not run in the emulator or on a headset, so the modal fit, the stacking over Setup and Done returning to Setup are unverified.

Part of epic RockyRoad-cfr ([[keyboard-midi-xr-flow]]). Builds on [[2026-12-02-xr-setup-mic]] and [[2026-12-02-xr-setup-midi]].

- `ui/tuner.uikitml` is now a 37 x 23 cm modal (bordered, centered on the Setup panel) with Box 1, Box 2, Retune and Done. Header, intro and Bluetooth pages, input row, Gain, mic and headset warning overlays and their CSS are gone.
- `XRTunerScene` only borrows the detector Setup already opened and drives `TunerMachine`. All mic, permission, device, intro and reminder code was removed. Done and the auto-advance after In tune both return to Setup.
- Setup opens the mic with the part's pitch floor (`tunerMinHz`), since the modal cannot reopen it.
- `index.ts`: Tune keeps Setup mounted, covers it with the Setup scrim (`setCovered`) and turns its ray input off. The tuner panel sits 3 mm in front. The corner button is Setup's own Song button and stays inert behind the modal.
- Done uses new `public/tuner-check-dark.svg`. The Fix or Skip modal was already built in RockyRoad-cfr.8.
- The scrim is opaque, so Setup is hidden rather than dimmed behind the modal. A translucent one z-fights.
- The dev raw-audio capture (`tuner0` uploads) lived in the tuner's mic stage and was dropped with it. Re-add it on Setup's mic if needed.
- Dimming Setup instead of hiding it is follow-up RockyRoad-5mv. uikit has no background alpha, and unicode check glyphs are unlikely to exist in the Inter subset, so the only untried route is `opacity` on Setup's own content, to be checked on a headset.
