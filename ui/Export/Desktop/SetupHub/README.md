# Desktop Setup hub mock (RockyRoad-mie)

Static mock of the desktop Setup screens (Keys and guitar) from `docs/planning/KeyboardMidiXRFlow.md`. Open `index.html` directly. Method follows `ui/Export/XR/SetupHub`.

- Each frame is an iframe sized like the chosen viewport, so the real `@media` queries and the tuner layout tiers apply. Wide is shown at 50%.
- Frames are anchors (`#keys-midi-blocked`, `#guitar-tuner` and so on). `#all` shows every frame.
- LOCKED 2026-12-01 (switches removed from the strip, only Viewport remains): Song card today, Action row pinned bottom with 16 px like Back (tuner too), Short-landscape tuner on. The text below describes the options that were compared.
- Decisions strip, applied to every frame (before locking): Song card (hero art when tall as today, or the compact row at every size, Song page only because Setup is a separate page with no song data, as in the XR mock), Action row (today, pinned bottom with 16 px like Back is from the top, or a gap above the row equal to the None card's height with a 16 px fallback when it would scroll), Viewport (wide 1280x800, phone portrait 360x640, phone landscape 568x320) and Short-landscape tuner (on is the prototype in `TunerScreen.ts` and `desktop.html`, off is the committed behavior).
- The line under each frame is measured in the browser: Play (or Done) bottom against the viewport height, the tuner layout tier, and any scroll.
- `desktop.css` is a snapshot of `desktop.html` taken 2026-12-01 (base, dropdown, pre-scene, tuner), including the uncommitted short-landscape rules. `setup.css` is the proposed Setup screen CSS, not in `desktop.html` yet. `icons.js` is copied from `TunerScreen.ts`.
- Static: agrees layout and content, not focus or keyboard behaviour. The Large tuner canvas is simplified.

## What differs from the XR mock

- No Reposition, so the bar holds only Play, centered at half width.
- Request buttons (Request mic, Request MIDI) replace Exit VR, since the prompt is inline and nothing ends.
- Blocked cards point at the site settings icon (Vidstack settings-switch, `settings-switch.svg`) and have no button. The card polls and moves on when granted.
- Added MIDI unsupported (no Web MIDI, use Chrome or Edge).
- No mic requirements card, headset warning or Bluetooth reminder, since a flat page has no headset mic and speakers keep working.
- Tuner stays a separate screen, not a modal. Back reads Setup, the controls label reads Mic (was Input), Play becomes Done and returns to Setup.
- Song page Setup replaces Tune. Auto-tune on Play is dropped.

## Measured (2026-12-01)

- Every frame fits without scrolling at all three viewports with the short tier on.
- Tuner, phone landscape: short tier on fits (Done bottom 300 of 320), off scrolls 113 px.
- Tightest non-tuner frame in landscape: guitar Mic ready, Play bottom 288 of 320.

- Action row "pinned bottom" also applies to the tuner (Retune/Done 16 px from the bottom). "Card height gap" does not apply there, since the tuner has no Scoring card, so it stays as today.

## Setup button icon (LOCKED 2026-12-06: C)

- C is the OpenMoji wrench rotated 45 degrees, shipped as `public/setup-icon.svg` (desktop and XR).
- The strip dropdown still lists A to K for comparison. A uses `setup-icon-old.svg` (the previous upright wrench). B and D to K use SVGs with nested transforms, clips or `use`, which XR rendered as a white box (seen with E), so they would need flattening to plain paths before shipping.
