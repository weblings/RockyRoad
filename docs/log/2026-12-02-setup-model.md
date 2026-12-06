# Shared Setup model, copy, headset profile and saved Input

Id: 2026-12-02-setup-model
Status: done 2026-12-02 on `feat/MIDI_IO`, bead RockyRoad-cfr.2 closed. Committed on the branch, not yet merged to `dev` or `main`.

Part of epic RockyRoad-cfr ([[keyboard-midi-xr-flow]]). Builds on [[2026-12-02-permission-helper]]. Nothing is wired to a screen yet (RockyRoad-cfr.4, RockyRoad-cfr.7).

- `src/shared/SetupModel.ts`: `setupCardState` maps plain values (Input, permission, MIDI support, port count, first note, mic stream) to one card state, so MidiSource and the mic feed it without the model importing them. `songPlay` never asks. `setupPlay` opens Fix or Skip only for the agreed permission, no-keyboard and no-key-press states.
- An extra `checking` state covers a permission not yet read, so no card flashes. It plays unscored, as does unsupported MIDI. The agent had widened Fix or Skip to both and the owner reverted it to the agreed rule on 2026-12-02.
- `src/shared/SetupCopy.ts`: card text per platform, taken from the XR and desktop mocks (desktop Request, XR Exit VR). Blocked steps come from the shared recovery-steps table.
- `src/shared/HeadsetProfile.ts`: Quest or Horizon OS carries route labels, requirements, headset warning, Bluetooth reminder and external auto-select. Any other headset gets none of them.
- Quest detection is now `isQuestUserAgent` in `src/shared/MicLabel.ts`. `XRTunerScene` still has its own inline copy of the regex.
- `Settings.savedInput` keyed by InstrumentType, default none. Unknown values are dropped on load and MIDI reads as none on a non-Keys part. Every existing settings reader was checked against the new field.
- XR `appBlocked` is not modelled and stays in XR.
- Tests: SetupModel, HeadsetProfile, SavedInput. `npm test` 65/65, typecheck clean.
