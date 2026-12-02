# Shared permission helper

Id: 2026-12-02-permission-helper
Status: done 2026-12-02 on `feat/MIDI_IO`, bead RockyRoad-7wy closed. Committed on the branch, not yet merged to `dev` or `main`.

Part of epic RockyRoad-cfr ([[keyboard-midi-xr-flow]]). Scope was narrowed by the owner on 2026-12-02: the desktop MIDI UI moved to RockyRoad-cfr.3 and RockyRoad-cfr.5.

- `src/shared/PermissionState.ts` holds `permissionState(name)`, `pollPermission` (1 s, returns stop) and the platform x permission recovery-steps table. RockyRoad-cfr.2 imports the steps and RockyRoad-cfr.3 reads MIDI permission through it.
- The poll reports the first reading, then changes only. A query still in flight at stop is dropped.
- XR `micPermissionState` delegates to it. The Quest mic steps are the same strings, so the toast is unchanged and keeps its own poll until RockyRoad-cfr.6.
- Desktop copy marks the icon as the literal `[icon]`. The UI swaps in the settings-switch icon (RockyRoad-cfr.1).
- Unverified copy: the desktop MIDI option name in site settings ("MIDI devices") and the Quest MIDI option names on the Chromium settings page.
- Tests: `tests/PermissionState.test.ts`, 6 cases. `npm test` 40/40, typecheck clean.
