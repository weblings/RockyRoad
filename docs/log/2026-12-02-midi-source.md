# Shared MidiSource

Id: 2026-12-02-midi-source
Status: done 2026-12-02 on `feat/MIDI_IO`, bead RockyRoad-cfr.3 closed. Committed on the branch, not yet merged to `dev` or `main`.

Part of epic RockyRoad-cfr ([[keyboard-midi-xr-flow]]). Builds on [[2026-12-02-permission-helper]].

- `src/shared/MidiSource.ts` owns Web MIDI access, the input port list, hot-plug via `statechange` and Note On events. DOM-free with an injectable host, singleton `midiSource`.
- `refresh()` reads permission through the shared helper and opens access only when granted, so it never prompts. `request()` is the only prompt path. An unreadable `midi` query reads as prompt, so a browser without it is never auto-requested.
- Status is `{state, ports}`: unknown, unsupported, prompt, denied, no-device, connected, first-note. `onNote` delivers every Note On for the scorer adapter (RockyRoad-n6k.1).
- Note On with velocity 0 is not a press. The first press resets when the last port is removed.
- It does not poll. The UI drives `pollPermission` and calls `refresh()` on a change. A revoke while access is open leaves `connected`, noted on RockyRoad-cfr.5.
- Tests: `tests/MidiSource.test.ts`, 8 cases with a fake MIDIAccess.
