# Guitar and bass mic scoring in XR Play

Id: 2026-12-06-xr-mono-scoring
Status: done 2026-12-06 on `feat/PianoFeedback`, bead RockyRoad-8e9 closed. Checked on a headset.

- `src/shared/MonoPlayScoring.ts`: `MonoPlayScoring` wraps `NoteScorer` with the desktop mono options. XR has no seek hook, so a clock jump (back over 0.05 s or ahead over 1 s) resets results. Nothing is scored while paused.
- `startMonoScoring` in `src/xr/index.ts` runs for stringed parts with saved Input Mic. `resumeWithCountdown` sets the scene's grace period, as desktop does.
- Setup releases the mic and clears the detection floor when it hides, so Play sets the floor again and reopens. Play opens the mic only if permission is already granted. The library releases it.
- `MicTrackWatch` reopens a track that ended or stayed muted for 2 s, up to 3 times. A final failure shows only in the console and the `mono-frames` debug log.
- Headset result: works as expected for single notes. Chord detection is weaker (RockyRoad-kyq).
- Not done: desktop seek-bar reset for guitar and bass (RockyRoad-ltb).
- Tests: `tests/MonoPlayScoring.test.ts` (4). Typecheck clean, 92 tests pass.
