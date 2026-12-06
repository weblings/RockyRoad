# Desktop Setup MIDI cards

Id: 2026-12-02-desktop-midi-cards
Status: done 2026-12-02 on `feat/MIDI_IO`, bead RockyRoad-cfr.5 closed. Committed on the branch, not yet merged to `dev` or `main`. Typecheck and `npm test` pass. Not yet checked in a browser with a real keyboard.

Part of epic RockyRoad-cfr ([[keyboard-midi-xr-flow]]). Builds on [[2026-12-02-desktop-setup-screen]] and [[2026-12-02-midi-source]].

- `src/desktop/SetupScreen.ts`: the Input list offers MIDI for Keys. A saved `midi` on a part that can't use it reads as None.
- Cards: unsupported (Use Chrome or Edge), Request MIDI, blocked with the site settings steps, and the connect, press and done checklist. All text comes from `cardCopy`.
- Permission is polled while MIDI is chosen. Granted calls `midiSource.refresh()`. Denied calls `release()` first so a revoke with access open drops to blocked. Request MIDI is the only prompt path.
- Ports and the first Note On come from `midiSource.subscribe`. The checklist stays on done until Play.
- Switching Input away from MIDI releases access.
- `desktop.html`: checklist step CSS from the mock.
- Lessons filed: `npm test` is `tsx --test` (vitest fails every suite), and a MIDI revoke with access open needs `release()` first. See `docs/lessons/engine/`.
