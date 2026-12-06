# XR Setup modals on a separate scrim and modal panels

Id: 2026-12-05-xr-setup-modals-scrim
Status: built and committed on `feat/MIDI_IO`, RockyRoad-5mv closed. Typecheck, `npm test` and the uikitml compile pass. The owner reported the Setup play screen looks good on a headset, with the info modal checked earlier. Which alert paths were exercised was not recorded. The owner then confirmed the tuner modal on the new scrim works, so RockyRoad-cfr.10 is verified. The bead stays open because it depends on RockyRoad-cfr.8, which still needs its mic frames checked.

Follows [[2026-12-02-xr-tuner-modal]]. Part of epic RockyRoad-cfr ([[keyboard-midi-xr-flow]]).

- Setup is now dimmed behind every modal, not hidden. `ui/setup-scrim.uikitml` is a 40 x 30 cm panel at z 4 mm (`rgba(2, 2, 2, 0.84)`), shared by all modals.
- Modals are their own panels at z 15 mm: the tuner (37 cm), `ui/setup-info.uikitml` (28 cm) and `ui/setup-alert.uikitml` (32 cm, Fix or Skip and the Bluetooth reminder). Setup's in-panel `su-scrim` and modal cards are gone.
- Setup stays inert while a modal is open. Each alert button closes it and restores Setup first, then runs its action. `hideSetup` closes any open modal.
- The "Needs both" card is now a title, two bullets and a footer, with one Zest circled-info icon (`public/setup-info-icon.svg`, noted in `THIRD_PARTY_NOTICES.md`). The icon sits in a 2.7 cm round hover target. The icon opens the info modal, which the headset warning card's icon opens too. Its copy lives in `setupInfo` in `HeadsetProfile.ts`.
- Copy: the title lost its colon, step 1 reads "Plug mic into headset USB-C port", and the Bluetooth first line reads "External mic mutes headset speaker".
- Text sizes follow Grille's scale at 1 px = 1 mm: title xl 2.0 bold, items 1.3 to 1.4 bold, details xs 1.2 muted `#8c8c8c`. Tokens are `--ui-size-font-*` and `--ui-color-text-*` in `Grille/src/tokens/generated/tokens.css`.

## Why the modals drew behind or too wide

- Two dead ends first. A `Group` wrapper with `renderOrder` did nothing, and `depthWrite = true` on the modals made them z-fight, so it was reverted.
- `PanelUISystem` scales each document to fit `maxWidth` x `maxHeight` (0.4 x 0.3 on every panel), so smaller modals were drawn full width. Modals now set `maxWidth` to their own width.
- The `UIKitDocument` is itself a `Group` with `renderOrder` 0, which replaced the wrapper's group order. `orderPanel` in `index.ts` sets it on the document: Setup 0, scrim 1, modals 2.
- uikit also caches each root's distance on first sort, which explains the earlier dependence on viewing angle.

## Not done

- The desktop Setup keeps its own HTML modal. Page toasts for blocked permissions are plain DOM and unchanged.
- Info modal line 1 still says "speakers" while the Bluetooth reminder says "speaker". Make them match if wanted.
