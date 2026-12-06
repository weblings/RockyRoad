# XR Setup panel shell with Input dropdown and None

Id: 2026-12-02-xr-setup-panel
Status: paused 2026-12-02 on `feat/MIDI_IO`, bead RockyRoad-cfr.7 still open. Typecheck and `npm test` pass (76). The fit line is not yet measured in the dev emulator, which the bead needs before closing. Resume by running the XR flow Song, Setup, Play and screenshotting the Setup panel.

Part of epic RockyRoad-cfr ([[keyboard-midi-xr-flow]]). Builds on [[2026-12-02-setup-model]]. XR Mic and MIDI cards are RockyRoad-cfr.8 and RockyRoad-cfr.9.

- `ui/setup.uikitml` and `src/xr/XRSetupScene.ts`: back to Song, centered Input row, card region, Reposition (only with a saved calibration), Play, and an opaque Fix or Skip scrim. Card classes are hand-duplicated.
- Input offers None only, so the card never shows a state it can't draw. A saved Mic or MIDI reads as None without overwriting it. Picking an Input saves it per instrument.
- Play runs `setupPlay`. Fix or Skip is wired but unreachable until a Mic or MIDI card can be not ready.
- Song page: the secondary slot is Setup for Keys and parts with `tuningOffsets`, with Reposition moving onto Setup. Other parts keep Reposition there. Back from Setup keeps the chosen instrument and difficulty.
- `index.ts` owns the Setup panel entity and `hideSetup`, called wherever the other panels are hidden.
- Known gap: Tune has no XR entry until the Mic card (RockyRoad-cfr.8). `showTuner` is kept reachable through `world.globals.showTuner`.
- Existing: `song.json` still has two bare `padding` keys from `song.uikitml`, not fixed here.
- Lessons filed in `docs/lessons/engine/dev-environment.md` and `docs/lessons/ui-toolkit/assets-tooling-debugging.md`.
