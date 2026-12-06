# uikit/uikitml — syntax and styling

Id: lesson-uikit-syntax-and-styling

Gotchas in `.uikitml` markup/CSS-like properties themselves. See [`INDEX.md`](INDEX.md) for the
full ui-toolkit map.

---

## `.uikitml` has no CSS shorthand — and using it fails silently, far from the error
Tags: uikitml, css, shorthand, padding, margin
Applies-when: writing padding/margin/gap in .uikitml

`@pmndrs/uikit`'s schema has no combined `padding`/`margin`/`gap`, only the directional forms
(`padding-top`, `gap-row`, etc). The compiler doesn't validate this — `padding: 1 1 0 1;` compiles
straight through and only fails later at runtime, deep inside `interpret()`, far from the source
line. This includes **single-value shorthand** (`padding: 1;`) — not just multi-value — it compiles
straight through as a literal bare `"padding": "1"` key, the same silent-failure shape.

**Fix:** always write out directional properties individually, never shorthand, single-value
included. Before shipping, grep compiled `public/ui/*.json` for bare `"padding":`/`"margin":`/
`"gap":` keys.

---

## Every flex container needs explicit `display: flex` + `flex-direction` — nothing is inherited
Tags: uikitml, flexbox, display, layout
Applies-when: adding a container or wrapper div in .uikitml

**Symptom:** Content renders scrunched into a single horizontal row that scrolls sideways, when
it should stack vertically.

**Root cause:** A `<div>` (or any container) with no `class` — or a class that doesn't set
`display`/`flex-direction` — does not inherit layout behavior from anywhere. It's very easy to
add a purely structural wrapper `<div id="...">` (e.g. for a runtime `display:none`/`flex`
toggle) and forget it also needs its own layout properties, since in real CSS a bare `<div>` at
least stacks block-level children vertically by default — uikit has no such default.

**Fix:** Every container-role element needs an explicit `class` with `display: flex` and
`flex-direction` set, even ones that exist purely for id-based runtime toggling.

---

## Base button centering must be `display:flex + align-items:center + justify-content:center`, not `text-align:center`
Tags: buttons, centering, flexbox, text-align
Applies-when: centering button content in uikit

**Symptom:** Button labels/icons are horizontally centered but not vertically — looks
subtly "off," especially in fixed-size square buttons where a single glyph needs to be centered
on both axes.

**Root cause:** `text-align: center` only centers inline content within its own box on the
horizontal axis. It doesn't replicate a real `display:flex; align-items:center;
justify-content:center` button (the actual convention this project's `panel.css` `.button` base
class uses).

**Fix:** Always use the flex-centering trio for anything meant to look like this app's standard
button, not `text-align`.

---

## `classList.remove()` warns (loudly, every render) if the class isn't currently present
Tags: classList, warnings, state-classes
Applies-when: toggling state classes on uikit elements

Unconditional `classList.remove('state-a', 'state-b')` before adding the active one (a normal DOM
pattern, silent no-op there) makes `@pmndrs/uikit`'s `ClassList.remove()` (`components/classes.js`)
`console.warn` every time, since it's not a no-op here — noisy but cosmetic.

**Fix:** guard with `classList.contains()` before `remove()`/`add()`. See `_setActiveClass()`/
`_setSwatch()` in `XRSettingsScene.ts` for the working pattern.

---

## `border-radius` only accepts numeric/pixel values — CSS's `50%` silently doesn't work
Tags: border-radius, circles, css
Applies-when: making a round element in .uikitml

**Symptom:** A circular element (`width`/`height` equal, `border-radius: 50%` to make a circle —
the standard CSS trick) doesn't render as a circle.

**Root cause:** uikit's own `.uikitml` compiler warns about this directly (rare — most gotchas in
this doc fail silently): `Property "borderRadius" with value "50%" may not be supported. Border
radius properties only support pixel values (use "10px" or "10")`. Percentages aren't accepted for
any `border-*-radius` property, unlike `width`/`height`/`padding`/etc., which do take percentages.

**Fix:** Use half of the element's own (fixed) `width`/`height` as a literal number instead of
`50%` — e.g. a `width: 4; height: 4;` circular button needs `border-radius: 2;`, not
`border-radius: 50%;`. Only works cleanly when width/height are fixed, known values (which is true
for icon buttons/thumbs/dots — the only things that tend to need a true circle).

---

## Adding a fixed-height sibling above `flex-grow: 1` centered content needs no layout math
Tags: flexbox, flex-grow, centering, layout
Applies-when: inserting a header or sibling above centered content

**Finding:** Adding a new header row (e.g. a back button) above an existing section that was
already `flex-grow: 1` with `align-items/justify-content: center` required no changes to that
section at all — it automatically shrank to fill and re-center within whatever space the new
sibling left behind. Flexbox already owns that recompute.

**How to apply:** Don't manually offset/recenter existing centered content when inserting a new
fixed-size sibling above it in a column flex container — check whether it's already `flex-grow: 1`
and self-centering first, since it usually already is in this codebase's panels.

---

## No CSS Grid — `@pmndrs/uikit`'s flex schema is Yoga-based, flexbox only
Tags: grid, flexbox, yoga, layout
Applies-when: porting a CSS Grid layout to uikit

**Symptom:** Considering how to port a 3-column `grid-template-columns: repeat(3, 1fr)` song list
(Library) into `.uikitml`.

**Root cause:** Confirmed by reading `@pmndrs/uikit`'s flex property schema directly — there is no
`display: grid` and no grid-template-* property of any kind. Flexbox (via Yoga) is the only layout
model available.

**Fix:** `display: flex; flex-direction: row; flex-wrap: wrap;`, with each item given a **literal
cm width** (not a percentage) sized for however many columns are wanted within the container's
known interior width.

---

## `UIKit.Image` and `UIKit.Text` exist alongside `UIKit.Container`, same constructor shape
Tags: uikit-constructors, image, text, runtime-nodes
Applies-when: building uikit elements at runtime

**Finding:** `new X(inputProperties?, initialClasses?, inputConfig?)` — identical shape across all
three, confirmed via `@pmndrs/uikit`'s own component source and now via Library's runtime-built
song rows: `new UIKit.Image({ src: url }, ['some-class'])` /
`new UIKit.Text({ text: 'a string' }, ['some-class'])` compose exactly like `.uikitml` markup does.

**How to apply:** Any future runtime-built row/list can use `Container` + `Image` + `Text`
together, not just bare `Container`s (previously only exercised by Play HUD's plain, childless
section-tick marks).

---

## A `class="foo"` with no matching `.foo { }` rule compiles and runs silently
Tags: classes, validation, compiled-json
Applies-when: before an in-headset handoff, or an element renders unstyled

**Symptom:** None visible — the element just renders unstyled/inheriting from its parent. No error,
no warning.

**Root cause:** The compiler doesn't cross-check that every class referenced in markup has a
corresponding rule in the `<style>` block.

**Fix:** Write a small Node script that loads the compiled `public/ui/*.json`, walks every
`element.properties.class`, and diffs against `Object.keys(json.classes)`. One real instance found
this way (a `sort-label` span had the class in markup but no rule — harmless here since it
inherited color/font-size from its parent button, but easy to miss otherwise).

**How to avoid next time:** Run this diff — alongside the shorthand-property grep above — on the
compiled JSON before every in-headset handoff, not just eyeballing the source file.

---

## No clip-rect and no background alpha: build wipes from overlay strips and use near-opaque overlays
Tags: wipe, clip, overlay, opacity, border, absolute
Applies-when: porting a CSS clip-path reveal, a translucent scrim, or a border animation to uikit

uikit has no `clip-path` and no background alpha (`opacity` fades the element and its children).
An absolute child is positioned inside its parent's border, so a strip meant to cover the border
misses it by the border width.

**Fix:** give the box no border of its own and draw the border as a full-size absolute child, so
strip coordinates match the border exactly. Animate a wipe with thin white strips whose
`positionLeft`/`width` percentages change, stopped short of the rounded corners, then swap to a
full white border at 100%. A translucent scrim (`opacity` below 1) over images lets them z-fight
through it (Box 2 checks flickered over the In tune scrim), so make the scrim fully opaque and set
the covered elements to `display: none` while it shows.

A modal panel over another panel (the XR tuner over Setup) hits the same limit, so the panel behind
is hidden by an opaque scrim, not dimmed. Swapping image checks for unicode glyphs doesn't help: the
glyph subset is hand-picked (see `text-rendering.md`) and every icon on the panel behind would still
z-fight. A translucent rgba scrim plus `render-order` on the scrim and its children (same panel) still
flickered by viewing angle on a headset. What worked (RockyRoad-5mv): a separate translucent panel
entity between the two, with draw order set per layer. See `panels-visibility-lifecycle.md`, the
entry on draw order and the `UIKitDocument` group.

---

## A column inside a centered card needs an explicit width or its text wraps and overlaps
Tags: card, wrapping, overlay, width, centering, text
Applies-when: stacking text lines in a flex-column wrapper inside an overlay or card

**Symptom:** A wrapper div holding two text lines shrink-wrapped to its narrowest content. The longer line wrapped onto a second line that drew over the line above, and the stack overflowed into the buttons below.

**Fix:** give the wrapper `width: 100%` of a card with a fixed width, one span per line, and keep each line well under the card's inner width. For a message on the opaque scrim, center a bordered card (`#1a1a1a`, border `#333333`, rounded) in the `.overlay` instead of loose text. Nudge a flex-centered child with `position-type: relative` and a small `position-top`, and space a button from text with `margin-top`. Budget the card height against the overlay, because overflow is silent.
