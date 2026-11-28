# Desktop Setup hub mock (RockyRoad-mie)

Static mock of the desktop Keys Setup screens from `docs/planning/KeyboardMidiXRFlow.md`. Open `index.html` directly.

- Frames are anchors (`#song`, `#midi-press`, `#mic-ready`, `#modal-midi` and so on). `#all` shows every frame.
- View switches apply to every frame: window size, card width, card area (fixed height or hugging the card), and zoom. `?win=390x740&card=480` presets them.
- Styles are copied from `desktop.html` into `mock.css`, icons come from `public/`. The short-window rules are applied by class, since frames are not real viewports.
- A caption line flags a frame that scrolls at the chosen window size.
- Copy is not locked. Static: agrees layout and content, not focus or keyboard behaviour.
- Differs from XR: no Reposition or Exit VR, Play is centered, and Quest-only mic cards are gone.
- Not covered yet: guitar Setup and tuner placement, the global Settings control.
