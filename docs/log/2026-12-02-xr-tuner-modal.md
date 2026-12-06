# XR tuner as a modal over Setup

Id: 2026-12-02-xr-tuner-modal
Status: built on `feat/MIDI_IO`, bead RockyRoad-cfr.10 verified on a headset 2026-12-05 but still open, blocked by RockyRoad-cfr.8. Typecheck, `npm test` and the uikitml compile pass. Not run in the emulator or on a headset when first written. The owner confirmed on 2026-12-05 that the modal works, on the separate scrim from [[2026-12-05-xr-setup-modals-scrim]].

Part of epic RockyRoad-cfr ([[keyboard-midi-xr-flow]]). Builds on [[2026-12-02-xr-setup-mic]] and [[2026-12-02-xr-setup-midi]].

- `ui/tuner.uikitml` is now a 37 x 23 cm modal (bordered, centered on the Setup panel) with Box 1, Box 2, Retune and Done. Header, intro and Bluetooth pages, input row, Gain, mic and headset warning overlays and their CSS are gone.
- `XRTunerScene` only borrows the detector Setup already opened and drives `TunerMachine`. All mic, permission, device, intro and reminder code was removed. Done and the auto-advance after In tune both return to Setup.
- Setup opens the mic with the part's pitch floor (`tunerMinHz`), since the modal cannot reopen it.
- `index.ts`: Tune keeps Setup mounted, covers it with the Setup scrim (`setCovered`) and turns its ray input off. The tuner panel sits 3 mm in front. The corner button is Setup's own Song button and stays inert behind the modal.
- Done uses new `public/tuner-check-dark.svg`. The Fix or Skip modal was already built in RockyRoad-cfr.8.
- The scrim is opaque, so Setup is hidden rather than dimmed behind the modal. A translucent one z-fights.
- The dev raw-audio capture (`tuner0` uploads) lived in the tuner's mic stage and was dropped with it. Re-add it on Setup's mic if needed.
- Dimming Setup instead of hiding it was follow-up RockyRoad-5mv. Same-panel attempts failed, see the section below. A separate scrim panel later worked, see [[2026-12-05-xr-setup-modals-scrim]].

## Dimming Setup behind the modal (RockyRoad-5mv, tried and reverted)

- Tried a translucent scrim (`rgba(10, 10, 10, 0.6)`) on Setup's own `.scrim`. The compiler passes rgba through and uikit 1.0.74 draws the alpha. On a headset the icons still z-fought the scrim.
- Cause: panels, Images and SVGs default to `depthWrite: false`, so nothing is depth-rejected. Coplanar transparent objects at equal distance sort unstably.
- Tried `render-order: 10` on the scrim and `render-order: 11` on everything inside it. It compiles, but whether the modal drew above the scrim depended on the viewing angle. Cause not confirmed.
- `depth-test: false` compiles to the string `"false"`, which is truthy, so it would have to be set from TypeScript. It was not tried on a headset.
- Reverted to the opaque scrim, so Setup is still hidden, not dimmed.
- Next idea: a separate dim `PanelUI` entity between Setup (z 0) and the tuner (z 0.003), so the layers differ in world depth. Needs its own uikitml, entity, interactivity and show/hide handling. Not built.
