# Desktop tuner short-landscape mock (RockyRoad-3da)

Compares today's tuner (clipped, no scroll) with option B on Android landscape sizes. Open `index.html` from the folder.

- `desktop.css` is a snapshot of the `desktop.html` style block taken 2026-12-05. `b.css` is the proposed override. Icons come from `../SetupHub/icons.js`.
- Option B: Back, Mic, Gain and Retune share one row, Done is hidden (it does the same as Back), and the tuner boxes sit below.
- B uses `display: contents` on `.tuner-body` and `.tuner-main`, so the real change must observe `.tuner-screen` instead of the body in `applyLayout`.
- Static: the needle is fixed. Inter is not loaded, so text widths differ slightly.
