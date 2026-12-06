# Guitar chord scoring from the mic, and the Keys mic accuracy note

Id: 2026-12-06-guitar-chord-scoring
Status: done 2026-12-06 on `feat/PianoFeedback`, beads RockyRoad-kyq, RockyRoad-awi and RockyRoad-n6k.5 closed. Owner judged chords good enough on desktop and XR.

Follows [[2026-12-06-xr-mono-scoring]].

- `src/shared/ChordCheck.ts`: `ChordScorer` verifies the chart's chord from 16384 raw samples, checked 0.4 and 0.52 s after the chord time. Score is notes found times the share of peak energy they explain. Pass is 0.44, or 0.38 for two-pitch shapes. `NoteScorer` skips chord indices.
- Fixed with it (RockyRoad-awi): imported-chart chords counted any pitch as a hit and drew no flash.
- Muted strums are left unscored. Chord flashes land about half a second after the strum.
- Takes on the `ChordDrillGuitar` dev song, shipped rule: cable and webcam correct takes 12 of 12. A wrong-chord webcam take passed 1 of 11 wrong. Headset with a USB mic passed 10 of 12 on the last full take. Which of its strums were correct was not recorded.
- Silence cutoff lowered to 0.00005 raw RMS after the headset mic measured far quieter than desktop. A quiet room passed under 1 percent of checks. The 24x gain ceiling stays, since chords use pre-gain audio.
- Thresholds were tuned on the same player's takes, so other players and guitars are untested.
- `?debug=chord-frames` records play audio on desktop and XR. `tools/chord-eval.ts` replays it through the shipped rule. Recordings are sent when leaving Play.
- RockyRoad-n6k.5: desktop Keys Setup got an (i) modal on mic accuracy. The guitar and bass disclaimer was dropped.
- Tests: `tests/ChordCheck.test.ts` (3). Typecheck clean.
