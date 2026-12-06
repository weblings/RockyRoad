# Engine — this project's XR/3D rendering internals

Id: lesson-engine-xr-3d-rendering

Facts specific to this project's own scene/coordinate/rendering code (not third-party API
surface). See [`INDEX.md`](INDEX.md) for the full engine map.

---

## XRProto: local-Z refactor required before XR is visible
Tags: xr, coordinates, local-z, highway
Applies-when: highway geometry disappears in XR, or porting a scene to XR

**Symptom:** Highway geometry disappears within seconds of entering XR. No errors.

**Root cause:** Geometry was using absolute song-time Z coordinates (`z = time * -timeScale`). In XR the mesh is parented under a scaled anchor near the world origin. As `currentSecond` advances, the geometry drifts arbitrarily far in −Z — out of the visible frustum almost immediately.

**Fix:** Switch to local Z: `z = (time - currentTime) * -timeScale` so the now-line is always at Z=0 in mesh-local space. A `toZ(songTime)` helper on `ChartScene3D` encapsulates this. **Both `FretPlayerScene3D` and `KeysPlayerScene3D` require this refactor before they work in XR.**

---

## XRProto: Charts without `song.ogg` freeze the highway
Tags: song-player, audio, timer, highway
Applies-when: a chart without audio doesn't scroll

**Symptom:** Notes render but don't move regardless of pressing play.

**Root cause:** Some charts ship JSON-only with no audio file. `SongPlayer` requires a decoded audio buffer before `play()` does anything, so time never advances.

**Fix:** `SongPlayer.play()` now works as a pure timer even with no audio — it creates an `AudioContext` for timekeeping whether or not a buffer was loaded. Audio playback is conditional on the buffer existing. Charts without `.ogg` now scroll correctly.

---

## FretPlayerScene3D: `getFretPosition()` is non-linear — don't reason about it in "N frets"
Tags: fret-position, culling, geometry
Applies-when: sizing anything in fret-position units

**Symptom:** An XR culling window sized as `getFretPosition(9)` (intended: "~9 frets of half-width") turned out to be wider than the *entire* 24-fret neck, silently making the culling a no-op.

**Root cause:** Fret spacing is equal-tempered — `getFretPosition(fret) = 300 * (1 - 2^(-fret/12))` — and compresses logarithmically toward the body. `getFretPosition(9) ≈ 121.6` while `getFretPosition(24) = 225` (the full neck); the "9-fret" value alone is already more than half the total span.

**Fix:** When sizing anything in fret-position units, sanity-check the number against `getFretPosition(24) = 225` (the full neck span) rather than assuming it scales linearly with fret count.

---

## QuadBatch re-uploads its full buffer capacity every frame (known, not yet fixed)
Tags: quadbatch, performance, buffers, gpu-upload
Applies-when: investigating XR frame dips or editing QuadBatch.flush

**Symptom:** Suspected but unconfirmed contributor to frame dips in both Keys and Guitar highways.

**Root cause:** `QuadBatch.flush()` sets `needsUpdate = true` on the position/color/uv `BufferAttribute`s with no `addUpdateRange()` call. On the installed Three.js (0.181.0), a blanket `needsUpdate = true` uploads the *entire* attribute array, not just the actively-used portion — so every frame re-uploads all 43,688 quads' worth of buffer (~6MB across position/color/uv) regardless of how many quads (`numQuads`) are actually in use this frame. `setDrawRange` already correctly limits what's *rendered*; it does nothing for what's *uploaded*.

**Fix (not yet applied):** Call `positionAttr.addUpdateRange(0, numQuads * 3)` (and the equivalent for color/uv) before setting `needsUpdate = true`, so only the used portion re-uploads. Worth doing before chasing further XR performance work — likely a bigger win than anything draw-call-count related.

---

## Resizing a canvas backing a live `CanvasTexture` at runtime is unreliable — build fixed presets instead
Tags: canvas-texture, resize, sprite, labels
Applies-when: a CanvasTexture stops updating after resizing its canvas

**Symptom:** A world-space label `Sprite` whose canvas was resized-to-fit on every text change (to
avoid clipping long strings) would stop visually updating after the first draw — computed text was
correct (logged), no exception thrown, `tex.needsUpdate = true` was set, yet the old bitmap stayed
on screen.

**Root cause:** Not conclusively pinned down. Two targeted fixes were tried and neither resolved
it: (1) Chromium-based browsers can skip the implicit clear/context-reset that `canvas.width = x`
normally triggers when `x` equals the current width — added an explicit `clearRect()`, no change;
(2) changing a texture's base pixel dimensions after creation is a known rough edge for WebGL
mipmap regeneration, more so on mobile GPUs — disabled `generateMipmaps`/set `minFilter =
LinearFilter`, no change. The actual fix was structural, not a patch: stop resizing at runtime.

**Fix:** When a canvas-backed texture's content is one of a small, known set of possibilities
(e.g. a handful of instruction strings), render each to its own fixed-size canvas/texture **once**
at startup and swap which texture the material's `.map` points at, rather than mutating one
shared canvas's dimensions and redrawing it live. Never resized after creation, this class of bug
can't happen at all.

---

## XR's fixed-volume culling turns a cosmetic camera-convergence lag into actually-missing notes
Tags: culling, camera, xr, hand-fret
Applies-when: notes missing at song start in XR but fine on desktop

**Symptom:** A song opening far up the neck (`HandFret` ~10-12) rendered no notes or fret numbers
for the first several seconds in XR, catching up gradually. Identical song played correctly from
the start on desktop.

**Root cause:** `FretPlayerScene3D.inVolumeFret()` culls anything outside a fixed AR volume window
in XR, but is unconditionally `true` on desktop (`if (!Scene3D.xrMode) return true;` — desktop
relies on the camera frustum instead). `FretCamera.positionFret` starts at a hardcoded default (`3`)
and only lerps toward the real target over time; on desktop that lag is just a cosmetic pan, but in
XR any note outside the still-converging volume during that lag is never drawn at all.

**Fix:** Added `FretCamera.snapToFret()`, called once from `FretPlayerScene3D`'s constructor with
the first note's `HandFret`, so the position starts correct instead of lerping there from a
one-size-fits-all default.

---

## A flat "ground decal" quad is nearly invisible near-parallel to the camera — and XR has nothing behind it to fall back on
Tags: rendering, decals, contrast, xr, fretboard
Applies-when: a flat quad or line looks too thin in XR

**Symptom:** String-color fretboard lines and highway lane lines read as extremely thin/low-contrast
in XR, much more so than on desktop.

**Root cause:** These lines are quads lying flat in the XZ plane (`heightOffset` constant across all
4 vertices) — effectively decals painted on the fretboard surface. The camera's view direction is
dominated by -Z with only a shallow pitch (desktop: ~15°), so a flat decal's on-screen height is
proportional to `thickness × sin(pitch)` — small by construction, and literally zero at a true
head-on view. XR (`SessionMode.ImmersiveAR`) also has no scrim or background of any kind behind the
highway, unlike desktop's opaque canvas, so there's nothing to give these elements contrast even
when some sliver of them is visible.

**Fix:** Gave the string-color lines a companion quad standing upright at a constant Z — the same
orientation already used by the correctly-visible `drawFretVerticalLine` fret dividers, just running
along X instead of Y. Elements whose *length* runs along Z (sustain trails, slides) hit the same
problem from a harder angle — a single companion wall doesn't fix a truly head-on view for those,
since the length axis itself is the near-parallel one; that needs real cross-sectional extrusion or
camera-facing billboarding, not yet done.

---

## `Scene3D.xrMode = true` must be set before any scene construction
Tags: scene3d, xr-mode, init-order
Applies-when: changing XR entry-point imports or scene construction order

**Symptom:** XR scenes create an owned `THREE.Scene`, add the QuadBatch mesh to it, then fail when IWSDK tries to register the same mesh — or the mesh renders twice.

**Root cause:** `Scene3D.xrMode` is a static flag checked in the constructor. Any code path that constructs a `Scene3D` subclass before the flag is set will create a `THREE.Scene` and add the mesh to it.

**Fix:** Set `Scene3D.xrMode = true` at the very top of `src/xr/index.ts`, before any other imports that could transitively construct a scene. It's the first executable line in the XR entry point.

---

## A hand-rolled `raycaster.intersectObject(x)` test has no concept of occlusion — it can "hit" X even when something closer actually blocks the ray
Tags: raycast, occlusion, grab-bar, pointer-events
Applies-when: writing custom hit-testing instead of pointer events

**Symptom:** Tapping almost anywhere on a uikit panel (not just near the visible grab-bar handle)
would occasionally trigger the grab bar's billboard-rotation for a single frame — worse at panel
edges, worse still on the much-wider Library panel than the standard 0.4m panels.

**Root cause:** The custom grab-detection code polled `pad.getButtonDown(Trigger)` each frame and
tested `raycaster.intersectObject(grabBarHit)` in isolation — a raw geometric test against that one
small plane, with no concept that the panel (parented in front of/above it) should occlude the ray
first. An edge-aimed ray from a hand held low/in front is far more likely to geometrically cross the
bar's plane en route to a wide panel's far edge than a ray aimed at the panel's center. IWSDK's own
`RayInteractable`/`DistanceGrabbable` on the same object — which do real scene-wide nearest-hit
resolution — never made this mistake, confirmed by adding a real `pointerdown` listener alongside
the custom code and finding it never fired in the false-positive cases.

**Fix:** Replaced the per-frame poll + isolated raycast with real `pointerdown`/`pointerup`
listeners on the object itself (`grabBarHit.addEventListener(...)`) — the same event-driven,
occlusion-aware hit-test the framework's own grab component already relies on, instead of a
hand-rolled reimplementation of "was this clicked" that silently ignored anything in front of the
target.

---

## A continuously-moving target needs continuous damping, not a discrete from/to/duration tween
Tags: animation, damping, tween, billboard, grab-bar
Applies-when: animating toward a target that changes every frame

**Finding:** The grab bar's pitch billboard snaps between exactly three discrete states (tilt
up/level/tilt down), so a from/to/duration eased tween (remember a start value, ease to a fixed end
over a fixed time) fits it well. Yaw is a different shape of problem — `atan2(head, bar)` produces a
new target every single frame while the bar is being actively dragged, since both head and bar
position keep changing. Reusing the discrete-tween pattern for yaw would mean restarting a new short
tween every frame as the target keeps sliding away — jittery, not smooth.

**Fix:** Used continuous exponential damping instead — each frame, close a fraction of the *current*
angular gap to the live target (`1 - Math.exp(-delta / smoothTime)`), rather than animating between
two fixed endpoints. Applying the damping unconditionally (not gated on "is grabbed") lets it settle
naturally for a moment after release too, matching how the pitch tween already behaves outside its
own grabbed-check.

---

## Flipping a mesh visible at mount time isn't the same as flipping it once its transform is correct
Tags: visibility, transforms, highway, calibration
Applies-when: a mesh flashes at the wrong size or position for a frame after mounting

**Symptom:** Starting a guitar/bass song in XR showed the highway (and its countdown mesh, a
sibling under the same grab bar) briefly rendered enormous and mispositioned for a frame or two
before snapping to the right size/place.

**Root cause:** `buildGuitarHighway()` set `guitarGrabBarHit.visible = true` the instant the mesh
mounted, on the assumption that the bar's actual placement (`placeGuitarBar()` +
`applyGuitarHighwayScale()`, both in `CalibrationSystem`) was "instant enough" not to matter. But
the bar defaults to `Object3D`'s identity transform (position `(0,0,0)`, scale `1`) until something
explicitly places it, and that placement genuinely happens *after* the mesh-mount promise chain
unwinds back up to the caller — a real gap, not a same-tick guarantee, so at least one frame could
render at the stale/identity transform.

**Fix:** Don't flip visibility at mount time at all — let whichever caller actually corrects the
transform be the one to reveal it (`CalibrationSystem`'s `setGuitarBarVisible(true)`, already
correctly sequenced after placement in every calibration path). The one caller that doesn't go
through calibration (`onDifficultyChange`, mid-play) re-shows the bar itself right after rebuilding,
since its transform is already known-valid by that point.

---

## Keep the XR highway origin on the calibrated key, not the visible range
Tags: xr, calibration, keys, origin
Applies-when: a setting or chart changes which keys a highway shows while calibration assumed a fixed first key

`KeysPlayerScene3D.getKeyPosition` measured x from `minKey`, and calibration places the anchor assuming A0 is at x=0. With "full keyboard" off, `minKey` became the chart's lowest note and every note shifted along the real piano.

**Fix:** in XR the origin key is pinned to A0 (`originKey()`), so narrowing the range only changes which keys draw. Desktop still measures from `minKey`.

---

## Take calibration scale from the user's two touch points
Tags: xr, calibration, scale, keys
Applies-when: calibrating a virtual layout to a physical instrument with a fixed size constant

`PIANO_SCALE_88` fixed a white key at about 23.3 mm. A real 88-key piano here has 20 mm keys, so the layout matched at the center and drifted toward the ends.

**Fix:** divide the horizontal distance between the A0 and C8 touches by their 408 scene units, falling back to the standard scale outside plus or minus 30 percent.

---

## With depth testing off, layering is decided by quad submission order
Tags: rendering, quadbatch, draw-order, layering
Applies-when: one kind of shape must sit under or over another across many notes in a `QuadBatch` scene

Drawing each note's tail with its head let a later note's tail cover an earlier note's head. Changing height or Z does nothing, since `QuadBatch` never depth tests.

**Fix:** defer the lower layer, then place its quads beneath with `QuadBatch.moveQuadsUnder`. Text sprites are a separate batch and unaffected.
