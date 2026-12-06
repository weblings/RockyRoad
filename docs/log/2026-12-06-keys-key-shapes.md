# Key-shaped overlays for Keys on desktop and XR

Id: 2026-12-06-keys-key-shapes
Status: done 2026-12-06 on `feat/MIDI_IO`, bead RockyRoad-n6k.3 closed. Held keys in XR and the calibration outline were checked in the headset, held keys under real MIDI play were not.

Builds on [[2026-12-06-midi-keys-scoring]]. XR hit and miss visuals stay with RockyRoad-n6k.2.

- `src/shared/KeyShapes.ts`: `keyRects` and `keyOutline` give each key as rectangles or a closed outline, in white-key widths. A white key is a full-width front part plus a narrower upper part between its black neighbors. The ends (A0, C8) are not notched for black keys past the 88-key range.
- Two proportion profiles. `IMAGE_KEY_GEOMETRY` was measured from `piano.png` (black 0.585 wide, 0.656 long, black offsets per note) and is the desktop default. `MEASURED_KEY_GEOMETRY` is the owner's piano: white 2 x 10 cm, black 1.5 x 5 cm, set by `xr/index.ts`.
- `KeysPlayerScene3D` draws the held-key grey and the hand "play this" overlay through one `drawKeyShape`. The key length no longer needs the piano texture, so XR draws the overlays over the real piano.
- Desktop finding: the piano image is stretched across the visible range, not cropped, so it only matches the lanes with full keyboard on (the default). Procedural desktop keys were not built because XR has no use for them and the default case aligns.
- XR calibration fixes found in the headset: the highway shifted along the piano with full keyboard off (origin now pinned to A0), and the fixed 23.3 mm key scale drifted against 20 mm keys (scale now from the two pinch points, standard fallback outside plus or minus 30 percent).
- Calibration outline: `showKeyOutline` draws every key's outline in the right-hand blue during fine-tune and hides on Done or Library. Black keys are filled at the hint opacity so they read apart from white keys. White, grey and blue were tried, blue kept.
- Held keys in XR: `showHeldKeys` in `xr/index.ts` hands `midiSource.held` to the scene and reopens MIDI after Setup releases it. `refresh()` never prompts.
- Tests: `tests/KeyShapes.test.ts` (6 cases) and a held-note case in `tests/MidiSource.test.ts`. Typecheck clean, 88 tests pass.
