# Settings-switch icon adoption

Id: 2026-12-02-settings-switch-icon
Status: files committed 2026-12-02 on `feat/MIDI_IO`. Bead RockyRoad-cfr.1 stays open until the owner confirms the tooltip text in Chrome and Edge.

Part of epic RockyRoad-cfr ([[keyboard-midi-xr-flow]]). Follows the last icon adoption ([[2026-11-24-setup-wrench-icon]]).

- `public/settings-switch.svg` is the mock's icon with an origin comment. `THIRD_PARTY_NOTICES.md` lists it under Vidstack.
- `public/ImageManifest.json` is the UISheet0 atlas only and lists no SVG icons, so it is unchanged.
- The icon source is the media-icons GitHub main branch, not a pinned commit. `node_modules/media-icons` is not installed, so the 0.10.0 package was not checked.
- Wording from help docs, recorded in [[keyboard-midi-xr-flow]]: Chrome Help names the control "View site information", then "Site settings". No official Edge page was found. Third-party guides say "Permissions for this site".
