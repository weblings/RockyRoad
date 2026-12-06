# MIDI keyboard scoring on desktop Keys

Id: 2026-12-06-midi-keys-scoring
Status: done 2026-12-06 on `feat/MIDI_IO`, bead RockyRoad-n6k.1 closed. Desktop only, not yet tried on a real keyboard under load (RockyRoad-dgu).

Builds on [[2026-12-02-midi-source]]. Parent RockyRoad-n6k, XR follow-up RockyRoad-n6k.2.

- Cause of "no hit visuals with MIDI": nothing consumed `midiSource.onNote`, and `songPlayHitVisuals` returned false for any saved Input but Mic. Keys scoring existed only as mic Polyphon behind `?input=polyphon`.
- `src/shared/MidiNoteAdapter.ts`: `MidiScoring` maps Note On to an observation through `NoteTimeMapper` and `NoteScorer`. Exact integer pitch, no octave fold, chords score per note. `MIDI_LATENCY` is 5 ms input, 5 ms delivery, 30 ms output and no detector term. These values are estimates, not measured.
- `ActiveSceneScreen.setupMidi` runs for Keys when the saved Input is MIDI and hit visuals are on. It sweeps misses per frame and resets on seek or rollback. `songPlayHitVisuals` now returns true for saved MIDI once a keyboard is connected, with no key press needed on the song page.
- Hit visuals on the Keys highway: white strip at the now-line column fading over 0.5 s, red strip for a miss plus the note trail dimmed to 35%.
- Pressed keys: `MidiSource.held` tracks Note On and Note Off (and Note On with velocity 0), cleared on unplug and release, sustain pedal ignored. `KeysPlayerScene3D.pressedKeys` draws a grey overlay (0.5, 0.5, 0.53 at alpha 0.4) over the hand-colored key overlays. Top-down uses the piano image keys, the angled view marks the now-line column. The first try at 0.75 grey was too light.
- Not done: Keys mic scoring without the Polyphon flag (RockyRoad-n6k), XR (RockyRoad-n6k.2), `MIDIMessageEvent.timeStamp` age correction.
- Tests: `tests/MidiNoteAdapter.test.ts` (4), held-note case added to `tests/MidiSource.test.ts`. Typecheck clean, 81 tests pass.
