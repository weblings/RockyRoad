# Desktop Setup screen with None and Mic

Id: 2026-12-02-desktop-setup-screen
Status: done 2026-12-02 on `feat/MIDI_IO`, bead RockyRoad-cfr.4 closed. Committed on the branch, not yet merged to `dev` or `main`.

Part of epic RockyRoad-cfr ([[keyboard-midi-xr-flow]]). Builds on [[2026-12-02-setup-model]] and [[2026-12-02-permission-helper]]. Mock: `ui/Export/Desktop/SetupHub`.

- `src/desktop/SetupScreen.ts`: Input dropdown (None, Mic), cards from `cardCopy`, Fix or Skip modal, Escape acts like Back (closes the modal or an open menu first). The saved Input is per part type.
- The Input list offers None and Mic only. MIDI joins it with its cards in RockyRoad-cfr.5. A saved `midi` reads as None until then.
- Mic card: device, level meter, Gain and, for stringed parts, Tune. `src/desktop/MicControls.ts` is shared with the tuner. The card redraws only when its state changes, so a slider drag is never rebuilt.
- Permission is polled every second while Mic is chosen. A browser that cannot report it reads as prompt, so Request mic still shows. Granted opens the mic with no prompt. Request mic is the only call that can prompt.
- Switching Input away from Mic releases the mic.
- Song page: Setup replaces Tune for Keys and stringed parts. Play never asks. `songPlayHitVisuals` opens a granted mic first, then `songPlay` decides. `shouldAutoTune` and `lastTuningKey` are removed.
- `ActiveSceneScreen` takes `hitVisuals`. False skips the mic scorer and the mic prompt, so None plays unscored.
- Tuner stays its own screen. Back reads Setup, the controls label reads Mic, Play became Done and Back, Done and auto-advance all return to Setup. Setup restores the part and difficulty.
- `desktop.html`: Setup CSS from the mock plus the locked pinned-bottom action row, for every `.pre-screen` and the tuner.
