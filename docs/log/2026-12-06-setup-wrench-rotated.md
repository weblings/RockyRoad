# Setup button wrench rotated 45 degrees

Id: 2026-12-06-setup-wrench-rotated
Status: done 2026-12-06 on `feat/MIDI_IO`. Committed on the branch, not yet merged to `dev` or `main`.

Follows [[2026-11-24-setup-wrench-icon]]. Desktop Song page and XR panel both load `public/setup-icon.svg`.

- Locked option C: the OpenMoji wrench rotated 45 degrees clockwise, head up and right.
- The shipped file is one plain path with the rotation baked into its coordinates. `THIRD_PARTY_NOTICES.md` still credits OpenMoji 1F527.
- The Setup mock (`ui/Export/Desktop/SetupHub`) has a "Setup button icon" dropdown with options A to K. Its README records the lock.
- Compared and not chosen: B diagonal wrench from owner SVG, D to F double-ended wrenches, G to K wrench and screwdriver sets from owner SVGs.
- XR rendered option E as a white box. E used `clipPath`, `use` and group transforms. The cause was not confirmed, so flattening to plain paths is the working rule for any icon that ships.
- Options J and K were shipped to `setup-icon.svg` briefly as flattened paths and swapped out before commit. Neither was seen in XR.
- The owner cited OpenMoji 1F6E0 as the source of the owner SVGs. That was not verified, and no 1F6E0 art is in the shipped icon.
- Not checked: the rotated icon in the running desktop app or in XR.
