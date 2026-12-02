# Settings-switch icon adoption

Id: 2026-12-02-settings-switch-icon
Status: done 2026-12-02 on `feat/MIDI_IO`, bead RockyRoad-cfr.1 closed. Committed on the branch, not yet merged to `dev` or `main`.

Part of epic RockyRoad-cfr ([[keyboard-midi-xr-flow]]). Follows the last icon adoption ([[2026-11-24-setup-wrench-icon]]).

- `public/settings-switch.svg` is the mock's icon with an origin comment. `THIRD_PARTY_NOTICES.md` lists it under Vidstack.
- `public/ImageManifest.json` is the UISheet0 atlas only and lists no SVG icons, so it is unchanged.
- The icon source is the media-icons GitHub main branch, not a pinned commit. `node_modules/media-icons` is not installed, so the 0.10.0 package was not checked.
- Wording from help docs, recorded in [[keyboard-midi-xr-flow]]: Chrome Help names the control "View site information", then "Site settings". No official Edge page was found. Third-party guides say "Permissions for this site".
- Owner check 2026-12-02: both browsers show the tooltip "View Site Information", then "Site Settings". Chrome draws a tune icon and Edge a lock. The owner kept `settings-switch` for both.
