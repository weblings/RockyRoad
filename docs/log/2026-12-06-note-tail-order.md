# Note tails drawn under note visuals

Id: 2026-12-06-note-tail-order
Status: done 2026-12-06 on `feat/PianoFeedback`. Committed on the branch, not yet merged to `dev` or `main`.

- RockyRoad-msg: sustain tails drew over note heads and out of height order.
- Cause: `QuadBatch` has depth testing off, and `FretPlayerScene3D` submitted each tail along with its own note.
- Tails are now collected during the note loop, sorted so the highest string is on top, and moved under the note visuals with `QuadBatch.moveQuadsUnder`.
- The owner confirmed the fix works. Desktop shares the code and was not checked separately.
- Keys (`KeysPlayerScene3D`) was not changed.
