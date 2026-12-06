# Engineering hygiene

Id: lesson-engineering-hygiene

General software-design principles, each demonstrated via a real bug hit in this codebase. See
[`README.md`](README.md) for how entries get routed here vs. elsewhere.

---

## Async work gated by a live state flag needs the callback to re-check too, not just the call site
Tags: async, callbacks, stale-state, race
Applies-when: an async callback applies a result that depends on state that may change while it's in flight

An async operation started while a condition was true can resolve after that condition changes —
if the callback doesn't re-check the live state itself, it applies a stale result anyway. First
found in the now-removed `html2canvas` panel-capture pipeline: an idle-timeout overlay was
silently undone because a capture already in flight resolved after the panel went idle, and its
callback unconditionally applied the stale captured content.

**Fix:** re-check the live condition inside the callback itself, not just before starting the
async call.

---

## A codebase can have more than one loading path for "the" data model — find every producer/consumer
Tags: data-model, loading, song-source, manifest
Applies-when: adding a field to a shared data type or tracing why a field is missing at runtime

Threaded a new field through one loading path (`SongIndex.ts`) and assumed that was the data
model; the feature silently didn't work in-headset because a second, parallel manifest-based
loading path (`SongSource.ts`/`tools/bake-songs.ts`/`tools/song-server.ts`) never carried the
field. A clean typecheck doesn't catch a parallel path that independently builds the same shape.

**Fix:** when adding a field to a shared data model, trace every place that constructs the type,
not just the one found first.

**Recurred (tuner return):** `tuningOffsets` was built by `entryFromJson` but dropped by the manifest
wire format (`bake-songs.ts`, `song-server.ts`, `fromManifest`), so flipping `TUNER_ENABLED` still
showed no Tune button on the bundled songs. Check the flag's data dependency, not just the flag.

---

## Audit what a reused "load everything" function actually needs before reusing it wholesale
Tags: reuse, loading, song-player, highway
Applies-when: reusing a broad load/rebuild function for a narrower purpose

Reused a full song-loading pipeline (including a new `SongPlayer` + full audio re-fetch/decode)
for a difficulty-only highway rebuild that never needed to touch audio at all — then had to build
pause/preserve-position/reseek logic to paper over a problem that the reuse itself created.
Splitting out just the audio-independent part (chart fetch + scene build) made the
interruption-avoidance logic unnecessary rather than something to work around.

---

## Before deleting any shared global state, grep every reader/writer, not just the files being touched
Tags: globals, deletion, cleanup, grep
Applies-when: deleting or renaming shared global state, module-level variables, or legacy pipelines

A planned cleanup (deleting the legacy `panelMesh`/`uiPanel`/`panelTex`/`resizePanel`/`xrButtons`
html2canvas pipeline once the last known consumer migrated to uikit) turned out to be unsafe — a
completely different screen, not the one being migrated in that pass, independently read/wrote the
same globals for its own UI. "No longer used by the screen I'm touching" is not the same claim as
"no longer used by anything."

**Fix:** grep the whole directory the global lives in for every reader/writer before deleting it,
not just the files in the current change.

---

## A "resolve and cache a resource" helper shouldn't also have a side effect only some callers want
Tags: helpers, side-effects, pointer-events, caching
Applies-when: writing or reusing a resource-lookup/caching helper that also toggles state

A generic "poll until a resource resolves, cache it, run the callback" utility also flipped a
panel's `pointerEvents` to `'auto'` the first time it resolved — fine for the caller that meant to
show the panel, but it was also called by read-only paths that never meant to enable anything,
causing a still-hidden panel to become silently clickable.

**Fix:** keep resource-caching helpers free of side effects entirely — interactivity (or any other
side effect) should only ever be toggled by the explicit setter built for that purpose, never as a
byproduct of an unrelated read.

---

## Shared-module code can't rely on assets living next to mode-specific code
Tags: assets, imports, shared-module, desktop, xr
Applies-when: importing an asset from code under src/shared/

**Symptom:** `import pianoImageUrl from './assets/piano.png'` failed inside a shared scene-building
module because the file actually lived under a desktop-only assets folder.

**Fix:** Any asset a shared module imports must itself live somewhere the shared module can reach
(e.g. its own `src/shared/assets/`) — copy it there rather than reaching across into a
mode-specific directory, even if that's where the asset happened to originate.

---

## Tag each item with its source at load time, not at use time
Tags: data-model, sources, merging, library
Applies-when: merging items from multiple sources into one list

**Why:** Once items from multiple sources are merged into one flat list, there's no reliable way
to look up which source an item came from unless it was stored upfront — matching back by some
derived key (e.g. folder path) at use time is fragile once two sources can produce colliding keys.

**Pattern:** Wrap each item with its originating source at the point where sources are merged
(`{ entry, source }`), and have all downstream code read `source` off the wrapper instead of
re-deriving or looking it up later.

---

## `Promise.allSettled`, not `Promise.all`, when independent sources shouldn't fail each other
Tags: promises, async, sources, error-handling
Applies-when: loading from several independent sources in parallel

Loading from several independent sources (e.g. a bundled library plus an optional remote one) with
`Promise.all` means one source being unreachable fails the entire load. `Promise.allSettled` keeps
each source independent — a failing one logs a warning while every other source's results still
come through.

---

## Precompute a cheap existence flag instead of probing for a resource at render time
Tags: build-time, index, assets, 404
Applies-when: a consumer checks at runtime whether an optional per-item resource exists

**Pattern:** If an optional per-item resource's existence can be determined once at build/index
time (e.g. `hasArt: existsSync(path)`), store that flag on the item instead of having every
consumer either fire a pre-flight existence check or handle a runtime 404/`onerror`. The consumer
becomes a synchronous branch on the flag instead of an async or error-handling path.

---

## Recurring, inconsequential git noise from a file is a gitignore case, not a "check the diff" habit
Tags: git, gitignore, generated-files, line-endings
Applies-when: a tracked file keeps showing up modified with regenerated or meaningless changes

`public/songs/manifest.json` and `public/ui/*.json` showed up "modified" almost every session that
touched `dev`/`build` (both regenerate them from source every run) — never a real change, always LF
vs. the repo's CRLF convention, but still costing a manual diff each time to confirm that. Once a
tracked file goes stale-and-harmless-yet-dirty on a recurring basis, the fix isn't reviewing it more
carefully before each commit — it's removing it from git's view entirely.

**Fix:** if a tracked file keeps showing up dirty for content that's regenerated, inconsequential to
diff, or not meant to be reviewed, gitignore it rather than re-verifying it's noise every time.

---

## A shared low-level render helper's hardcoded behavior silently applies to every caller, not just the one you're changing
Tags: rendering, shared-helpers, call-sites, fret-lines
Applies-when: changing a shared draw/render primitive for one caller

**Symptom:** Adding a dark-edge outline to the fret-position divider lines also changed the
appearance of two unrelated hit/miss flash lines and the note-to-fretboard connector line.

**Root cause:** `drawFretVerticalLine` has four call sites (the fret grid, two flash-line uses, one
connector line); the outline was hardcoded inside the shared function body instead of being a
parameter, so every caller got it whether it wanted it or not.

**Fix:** Made the outline axis a parameter defaulting to "off," and only the intended call site
opts in. When changing a shared render primitive for one specific use, grep every call site before
assuming the change is scoped to the one you're looking at.

---

## A flow's own state machine needs explicit reset on every exit path, not just its normal completion path
Tags: state-machine, navigation, cleanup, calibration
Applies-when: adding a back/cancel/navigate-away exit to a multi-step flow

A "back to Library" handler for an in-progress multi-step calibration flow hid the relevant panel
but never reset the flow's own `state` field — so the per-frame system driving that flow kept
running its full step logic (including a world-space label that tracked the user's hand) well
after the user had navigated away, until the next time the flow was properly restarted.

**Fix:** Any exit path that isn't the flow's own designed completion (a back/cancel/navigate-away
button, in particular) needs to explicitly reset whatever state the flow's per-frame update reads
— hiding the UI doesn't imply the logic driving it has stopped.

---

## Custom code sitting next to a component doesn't make the component redundant — check exactly what the custom code reads vs. writes first
Tags: components, ecs, grab, refactor
Applies-when: removing an ECS component as apparently redundant next to hand-written code

**Symptom:** Mid-investigation, proposed removing an entity's `DistanceGrabbable` component as
apparently redundant, since custom code right next to it already seemed to handle "grab this bar
and reposition the panel."

**Root cause:** The custom code only ever *read* the object's current world position
(`getWorldPosition`) to compute billboard rotation — it never wrote position at all.
`DistanceGrabbable` was the only thing actually moving the object; removing it would have deleted
the real drag functionality, not a redundant duplicate of it.

**Fix:** Before calling any component "redundant" next to hand-written code that looks like it does
the same job, check precisely which properties that code actually assigns versus merely reads —
"looks self-contained" and "is self-contained" aren't the same claim, and the two can look identical
until checked.

---

## A visual "wrong by one" symptom can be a data bug, a render bug, or both — check which before fixing
Tags: debugging, off-by-one, chart-data, hand-fret, clamping
Applies-when: a visual is off by one and the cause could be data or render code

**Symptom:** A guitar highway's hand-position highlight excluded a fret that had a real note on it.
Fixing that (populating the chart's until-then-constant placeholder `HandFret` field) then exposed a
*second*, previously-invisible symptom: a `-1` fret briefly appearing in the same highlight.

**Root cause:** Two independent bugs that happened to look like the same "off by one" thing. First,
the chart data itself was degenerate — a deprecated converter had hardcoded `HandFret: 0` for every
note, so the highlight's `HandFret + 3` upper bound never moved regardless of what was actually
played. Once that was fixed with real per-note values, a second, pre-existing gap in the *rendering*
code surfaced: `HandFret - 1` was used as a draw coordinate in six places with no lower clamp, so a
genuinely correct `HandFret: 0` (the song legitimately opens in open position) produced a `-1`
coordinate that had simply never been exercised by any chart before.

**Fix:** Don't assume a "wrong by one" visual matches a single root cause. Trace whether the
*value* feeding a computation is actually correct data first (compare against a known-good
reference — here, a different song's real `HandFret` values) before concluding the *code* is wrong,
and don't stop after finding one cause if fixing it changes what's actually being exercised. Once
found, clamp values from external/authored data to their real valid domain at the point they're
used for positioning (`Math.max(0, ...)`/`Math.min(NUM_FRETS, ...)`) rather than trusting the data
to always stay in range.

---

## A generic helper's fallback for an optional field can be safe for the type it was written against and silently wrong for every other type reusing it
Tags: generics, fallbacks, optional-fields, piano, culling
Applies-when: adding a new type to a generic function that branches on an optional field

`getStartNote()`'s cull cutoff falls back to `EndTime ?? TimeOffset` when a note has no `EndTime`.
Guitar's `SongNote` always sets a real `EndTime`, so the fallback never engages. Piano's
`SongKeyboardNote` never sets it at all — so the fallback silently capped every held note's
on-screen lifetime at a fixed ~0.15s cushion, cutting sustained notes/chords off up to 1.5s early,
for as long as piano rendering existed.

**Fix:** when adding a new type to a generic function that branches on an optional field, check
what the fallback actually produces for a value that never sets that field — don't assume a
fallback that's a no-op for the type it was designed around stays a no-op for every other caller.

---

## Fixing a culling threshold to be more accurate can unmask a draw-time bug the old, tighter bound was hiding
Tags: culling, thresholds, rendering, piano, sustain
Applies-when: loosening a culling or filter threshold that downstream code may rely on

Making the fix above respect real `TimeLength` also exposed a second, previously-invisible bug:
`KeysPlayerScene3D`'s trail draw ran `Math.max(TimeOffset, currentTime)` to `TimeOffset + TimeLength`
with no check that the note hadn't already ended — harmless while culling kept notes in the loop for
at most ~0.15s past their start, but once a note could legitimately linger over a second (blocked
behind a longer neighbor sorted earlier by `TimeOffset`), it drew an inverted trail quad past the
highway's near edge. `FretPlayerScene3D` already had the needed guard (`noteSustain >= 0` clamp) —
piano's code just never had real end times to exercise the gap until now.

**Fix:** guard a "draw from now back to the note's end" call against the note having already ended
(`currentTime >= noteEnd` → skip) — don't trust an upstream culling window to have already excluded
it. When loosening a threshold to be more accurate, check what downstream code was implicitly
relying on the old, tighter one as a safety net.

---

## Smooth and gate a noisy signal for display, never for decisions
Tags: filtering, ui, state-machine, pitch-detection
Applies-when: a live sensor reading both drives a state machine and is shown to the user

A pitch needle fed raw detector output leapt around (harmonics and octave slips landed anywhere in
a ±600 cent range), but filtering that same value would also have delayed and blurred the tuning
pass/fail logic. Median filtering, easing and a clarity gate were applied to a separate display copy
only, so the needle calmed down while the state machine kept seeing every raw reading.

**How to apply:** keep the raw value for decisions, derive a display value for drawing, and expose
the filter strengths as named constants since their right values are found by feel.

---

## A screen borrowing App-owned shared UI must set and clear the context it reads
Tags: shared-state, settings-panel, screens, lifecycle
Applies-when: a new screen opens a panel or overlay that App owns and another screen configures

The desktop Settings panel is App-owned, but its guitar section and live-update callback were only
configured by `ActiveSceneScreen`. Opened from the tuner, the invert-strings option would have been
hidden and toggling it would not have reached the screen.

**How to apply:** before reusing the panel, grep what it reads (`activeInstrumentType`,
`onSettingsChange`, pause hooks), set those on mount and null them in `unmount()`.


---

## A hold timer driven by a jittery value needs a grace period before it resets
Tags: hysteresis, state-machine, dwell, ui, pitch-detection
Applies-when: a "stay in range for N ms" timer drives a progress animation from a noisy live reading

The tuner's lock outline filled over a 475ms dwell, but one raw reading outside ±10 cents (or one
detector dropout) cleared `dwellStart`, so the outline snapped back to empty. Smoothing the display
value did not help because the timer reads the raw value.

**How to apply:** reset the hold only after the value stays out of range (or missing) for a short
grace window (`DWELL_GRACE_MS`, 150ms), and clear the miss timer whenever a good reading arrives.

---

## A new component or resize behavior with no sketch reference gets ASCII wireframes before code
Tags: design, wireframe, layout, responsive, planning
Applies-when: building a UI component or page-resize behavior that has no existing design reference

The compact tuner layout started with no reference. Wireframing first caught a wrong assumption (4
strings, tuner has 6), a border wipe with no origin once the axis flipped, and controls placement
reversed twice, all before any code. Each size tier was cheap to drop (short landscape was).

**How to apply:** read the current code and logs first, then draw one ASCII box per state (idle,
extreme, locked) and per size tier, noting what each tier changes. Record the settled sketch in a
`docs/planning/` doc and build from that. Skip when a Figma or XR reference already exists.

---

## Derived display state belongs in an update step, not inside a draw function
Tags: rendering, state, refactor, drift
Applies-when: adding a second renderer (DOM, XR) for values a canvas draw function currently computes inline

`drawCanvas()` eased the needle and computed dwell progress as it drew, so no other renderer could read
them without duplicating the math. Two copies would drift, and the easing is stateful (it needs
exactly one update per frame), so calling the draw function twice would also double-step it.

**How to apply:** hoist the stateful math into one `update…(timestamp)` called once per frame before
all renderers, stored on fields they only read. Check what the draw function's early returns used to
skip, since the hoisted code now runs on those paths too.

---

## Keep a derived count in one enforced place, not copied into prose that nothing checks
Tags: docs, maintenance, duplication, counts, skills
Applies-when: writing "N entries" or any other derived number into a second document

The desktop-dom skill said "five entries" while the file had 13, because only the README table's count
was checked by `check-lessons.sh`. The skill copies served no purpose, since the skill already says to
grep `Tags:` and read only matches. Remove duplicate counts rather than adding a check for them.

**How to apply:** if a number can be derived, keep it where a script verifies it and link from elsewhere.

---

## Update a planning doc's Status line in the commit that builds the plan
Tags: docs, maintenance, planning, drift
Applies-when: closing a bead that implements part or all of a planning doc

[[tuner-compact-layout]] said "planned, not built" through two commits that built it (4bi.8, 4bi.9),
because those edits only touched the Breakpoints section. The stale Status was found a bead later.

**How to apply:** when a commit builds from a plan, edit the Status line in that same commit, even to
say "partly built, see bead X".

---

## Extract shared logic with side effects behind callbacks and derived state
Tags: refactor, shared-code, separation, tuner
Applies-when: moving state-machine or game logic out of a screen class so another platform can reuse it

The desktop tuner's phase logic called `detector.setGain` and unhid a DOM overlay mid-transition. Moved
as-is into `src/shared`, it would drag a detector and the DOM into XR.

**How to apply:** pass collaborator effects in as a constructor callback (`onGain`). Expose state the
view can poll (`phase`, `checkState(i)`, `takeCompleteHold`) instead of the logic touching the view.


---

## Gate a user warning on a condition known at entry, not on a timer
Tags: ux, warnings, timers, tuner
Applies-when: showing a "this setup won't work" notice for a known-bad configuration

The first weak-mic warning waited 15 s with no string finished. Headset logs showed every tuner visit was shorter than 15 s and the timer restarted on each visit, so it never appeared.

**How to apply:** if the bad state can be read directly (here, the input list holds only built-in routes), show the notice on entry and give it a Dismiss button. Use a timer only for states that cannot be known up front, and check real visit lengths in the logs first.

---

## Check a scoring proxy against the physics before calling the misses errors
Tags: analysis, ground-truth, tuner, measurement
Applies-when: judging a detector or classifier against labels inferred from app state

Scoring frames against "the string the tuner is on" counted 600 misses on a clean recording. Most were 400 to 500 cents below the target, which is the previously plucked string still ringing. The detector was right and the label was wrong.

**How to apply:** histogram the misses relative to the label before tuning anything. A tight cluster at a musical interval points to a labeling gap, not an algorithm fault.

---

## Re-check a ported default against the new platform's reliability
Tags: porting, defaults, xr, tuner
Applies-when: copying a desktop auto-launch or auto-run rule into XR or another platform

XR copied desktop's rule of opening the tuner before Play whenever the tuning changed. Desktop mics are dependable, but the Quest's built-in mic is gated to silence on guitar and only a USB mic works. The port made every XR user walk through a step most of them could not finish.

**How to apply:** when porting an automatic step, ask whether its input is as reliable on the new platform. If not, make it opt-in (a button) and log the decision with the evidence.

---

## Check that a hand-off has a consumer before tracking the producer side
Tags: planning, beads, hand-off, xr
Applies-when: a bead or design says to pass a live object (detector, stream, handle) from one screen to the next

RockyRoad-0q4.5 carried "hand the live PitchDetector into the active scene" while XR Play had no PitchDetector or NoteDetector at all. The gap was not the hand-off but the missing note detection, and it stayed hidden until someone asked why Play could not receive it.

**How to apply:** grep the receiving side for the type before specifying the transfer. If nothing consumes it, file the consumer as its own bead and drop the hand-off from the producer bead.

---

## Reset per-consumer options on a shared singleton when the consumer leaves
Tags: singleton, options, micsource, xr
Applies-when: adding a setter to a shared owner so one screen can tune it (thresholds, device, gain)

`MicSource` is shared by desktop and XR. XR needs a lower `minRms` for the quiet Quest mic, and a setter that is never cleared would leak that floor to the next consumer.

**How to apply:** the consumer that sets the option clears it in its own hide or teardown (`micSource.setDetection({})`), rather than relying on the next consumer to overwrite it.

---

## A shared wrapper that swallows errors must expose the last one
Tags: logging, micsource, diagnostics
Applies-when: moving a flow with detailed failure logs onto a shared owner that returns null on failure

`PitchDetector.create` rejected with a named error that the XR tuner logged (`mic-open-failed` with name and message). `MicSource.open` catches and returns null, so the move would have dropped that detail from the headset logs.

**How to apply:** keep the null contract for callers and add a `lastError` getter, then log from it where the old path logged.

---

## A readiness gate written for one input silently disables the next one
Tags: input, gating, hit-visuals, midi
Applies-when: adding an input source (MIDI) to a flow whose gate or setup function was written when only one existed (mic)

`songPlayHitVisuals` returned false for any saved Input except Mic, and `setupNoteDetection` only handled stringed parts with a mic. MIDI was received and shown in Setup, but a song never scored it, with no error anywhere.

**How to apply:** when adding an input, grep every gate keyed on the old choice (`!== 'mic'`, `hitVisuals`) and give each an explicit branch for the new input. Verify in the real play screen, not just Setup.

---

## A source that only emits events cannot answer "is it down now"
Tags: midi, state, midisource
Applies-when: a renderer needs current state (held keys) from a source that only publishes events (Note On)

`MidiSource` published Note On only, so the highway could not draw held keys. Subscribing in the renderer would duplicate Note Off and unplug handling.

**How to apply:** keep the state in the single owner (`midiSource.held`), cleared on unplug and release, and hand consumers the same Set instance to read each frame.

---

## A teardown that can run twice must no-op once another owner holds the resource
Tags: lifecycle, shared-state, micsource, idempotence
Applies-when: a screen's `hide()` or `stop()` releases a shared singleton such as the mic stream

`XRSetupScene.hide()` was called a second time after Play had started and released the shared mic stream the new owner was using, which ended the detector's track. Nothing in the screen's own code looked wrong.

**How to apply:** guard `hide()` on its own active flag and return early when already hidden. Grep every caller of a release before assuming it runs once.

---

## A filter tuned on one input's recordings can hide the only signal from another
Tags: filtering, polyphon, xr, tuning
Applies-when: reusing a tuned filter or gate on a different microphone, device or platform

The harmonic ghost filter was tuned on desktop frames, where octave-up readings were extras. On the Quest mic the detector reported the octave above the chart almost exclusively, so the filter hid every reading and no key lit.

**How to apply:** record a short run on each platform (`debug=polyphon`) and look at which pitches arrive before porting a filter. Treat "no output" after a port as a possible over-filter, not only a dead input.

## A cached reading that another call refreshes is stale for every consumer that skips that call
Tags: state, side-effects, meter, mic
Applies-when: reusing a display or helper that reads a "last value" field on a new screen

The mic meter was shared between the tuner and Setup, but read `lastRms`, refreshed only inside `detect()`. The tuner ran detection every frame, so only Setup showed a dead meter, with no error.

**How to apply:** have the reader take its own measurement (`measureRms()`), or check that the new screen runs whatever updates the field.

## A NaN passes a "reject if too far" check
Tags: nan, comparison, scoring, optional-fields
Applies-when: computing a distance from chart fields that a data format may omit

Imported charts store a chord as one note with no `String` or `Fret`. Its target pitch became NaN, `distance > tolerance` was false, and any pitch scored a hit. Hand-made test charts listed every string, so it never showed.

**Fix:** treat the stringless shape explicitly (`chordEvents`), and test scoring against a real imported chart's note shape.
