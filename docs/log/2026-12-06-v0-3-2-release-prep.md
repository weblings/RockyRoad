# 0.3.2 release prep

Id: 2026-12-06-v0-3-2-release-prep
Status: version bumped 2026-12-06 on `feat/PianoFeedback`. Not yet merged to `dev`/`main`, tagged or deployed. Bead RockyRoad-gns.

- Version 0.3.2 in `package.json` and the lockfile, CHANGELOG `v0.3.2` entry written by the owner.
- Observed: 96 tests pass, `npm run build` passes, and `dist/songs` has no dev-only drill songs. `npm run build:demo` was also run.
- `npm audit --omit=dev` reports 0. The full audit now lists dev-tooling advisories, unlike 0.3.1.
- `npm run build` rewrites `public/songs/manifest.json` without dev-only songs. Restore it before committing.
- Order: PR to `dev`, then `main`, then `v0.3.2` from GitHub Releases, then `npm run deploy` for the demo.
