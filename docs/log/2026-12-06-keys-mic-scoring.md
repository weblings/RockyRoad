# Keys mic scoring with Polyphon on desktop, cut from XR

Id: 2026-12-06-keys-mic-scoring
Status: done 2026-12-06 on `feat/PianoFeedback`, bead RockyRoad-n6k.4 closed. Desktop mic scoring ships. Keys mic is cut from XR for this release, follow-up RockyRoad-n6k.6.

Builds on [[2026-12-06-midi-keys-scoring]] and [[2026-11-21-polyphon-desktop-validation]]. Parent RockyRoad-n6k.

- Desktop: `ActiveSceneScreen.setupPolyphon` now runs when hit visuals are on and the saved Keys Input is Mic. `?input=polyphon` is no longer needed, the `pp.*` params still tune the config.
- Pressed-key visual for mic: `src/shared/HeardKeys.ts` smooths detector frames into a held-key set. A key lights at 50 percent of the last 100 ms and clears under 20 percent. Targets within 0.3 s are never dropped, so chords stay whole. Other pitches are dropped if a target or a stronger heard note sits 1, 7, 12, 19, 24, 28, 31, 34, 36 or -12, -24 semitones below. It never feeds scoring.
- Why duration and not probability: in the recorded Mary frames half of all runs last one frame (10 ms median) and some blips reach 0.96, while real held notes drop out for 16 to 130 ms. A probability threshold cannot tell the two apart.
- XR: `index.ts` ran the same pipeline in the headset (`PolyphonAdapter`, `NoteFramePipeline`, `HeardKeys`), with a restart when the mic track ends. It is unreachable now.
- Quest runs 2026-12-06 with an external mic (logs `2026-12-06T20-30-30`, `20-34-15`, `20-35-51`):
  - Detector ran at about 86 frames/s. `cpuLoad` was 0.50 to 0.81 beside rendering, 0.70 in the first run. This is the n6k.2 measurement.
  - Only 9 percent of frames had any note. Detected pitches were mostly one octave above the chart (chart 60 to 71, detections 79, 81, 84) plus noise at 23, 28, 89 to 102. Five notes reached the scorer in one run, two accurate hits on screen.
  - The mic track went `muted` after about 140 s and ended at 162 s, which stopped the detector. A second `hideSetup()` after play started had also released the shared stream, fixed by making `XRSetupScene.hide()` a no-op when already hidden.
  - The desktop-tuned ghost filter dropped the octave-up readings because they sit 12 above an expected pitch, so no keys lit.
- Decision: hide Mic for Keys in XR (`XRSetupScene.xrOffered`), treat a saved Mic as None in `showHeldKeys`. Guitar and bass keep Mic.
- Not done: XR Keys mic (RockyRoad-n6k.6), the `assetBaseUrl` fix and moving pitchplease to dependencies (RockyRoad-n6k), the (i) mic accuracy modal (RockyRoad-n6k.5). Not tried on a real piano under desktop mic since the filter changes.
- Tests: none added for `HeardKeys`. Typecheck clean, 88 tests pass.
