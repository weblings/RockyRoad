# Desktop Setup hub mock and short-landscape tuner

Id: 2026-12-01-desktop-setup-mock
Status: done 2026-12-01 on `feat/MIDI_IO`, bead RockyRoad-mie closed. Committed on the branch, not yet merged to `dev` or `main`.

Static mock of the desktop Setup hub from [[keyboard-midi-xr-flow]]. Open `ui/Export/Desktop/SetupHub/index.html` from the folder. Frames are anchors and `#all` shows every frame. The method follows the XR mock (RockyRoad-kqg). Frames are iframes sized to the chosen viewport so the real media queries apply.

## Owner decisions

- Desktop Setup matches XR behavior. Setup is its own page with no song data, as in the XR mock.
- Song page Play with an unready input plays unscored. Auto-tune on Play (`shouldAutoTune`) is dropped.
- Escape on Setup acts like `< Song`. There is no Done on Setup and success states stay until Play.
- Tuner stays a separate screen, not a modal. Tune in the mic card opens it, Back reads Setup, the controls label reads Mic and Play becomes Done and returns to Setup.
- Locked from the mock switches: Song card as today, Action row pinned bottom with 16 px like Back (tuner too, content centered between Back and the buttons) and the short-landscape tuner on.
- Single buttons are centered. Blocked cards use the Vidstack `settings-switch` icon, not a lock.

## Short-landscape tuner prototype

- Phone landscape (568x320) scrolled 113 px in the tuner. A `data-short` tier (body inner height under 380) allows the Medium layout from inner width 416 and shrinks box 1 from 110 px to 80 px.
- With the tier on, Done's bottom edge is at 300 of 320 px and nothing scrolls. Changes are in `src/desktop/TunerScreen.ts` (`applyLayout`) and `desktop.html`.

## Verification

- Headless Chromium over every frame at wide 1280x800, phone portrait 360x640 and phone landscape 568x320, with zero page errors and no frame scrolling after the decisions were locked.

## Follow-ups

- Desktop flow section of [[keyboard-midi-xr-flow]] rewritten to match.
- RockyRoad-wbx (0.3.2): the Settings overlay clips on short screens and Continue is unreachable. Not fixed.
- Adopting the `settings-switch` icon needs a `public/` copy and a `THIRD_PARTY_NOTICES.md` entry.
- `desktop.css` in the mock is a snapshot of `desktop.html` and goes stale as that file changes.

## Open

- Measure the built screens (RockyRoad-n6k work). The mock's fit numbers are a browser estimate.
- Check the browser's own wording for the site settings icon in Chrome and Edge.
