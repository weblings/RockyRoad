# Setup mic level meter

Id: 2026-12-06-setup-mic-meter
Status: done 2026-12-06 on `feat/PianoFeedback`. Committed on the branch, not yet merged to `dev` or `main`.

- RockyRoad-rw0: the Setup mic meter stayed at zero with permission granted, while the tuner meter moved.
- Cause: the meter read `PitchDetector.lastRms`, which only `detect()` updated, and Setup never calls `detect()`.
- Desktop and XR Setup now call `PitchDetector.measureRms()`, which reads the level without pitch detection.
- Permission flow unchanged: the mic opens on Setup only when access is already granted.
- The owner confirmed the fix works. Which platforms were checked was not stated.
