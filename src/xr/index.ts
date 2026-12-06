import './panel.css';
import './screens/song.css';
import './screens/reposition.css';
import './screens/settings.css';
import './screens/library.css';
import './screens/play.css';

import {
    type AssetManifest,
    type Entity,
    AssetType,
    AssetManager,
    CanvasTexture,
    DistanceGrabbable,
    Group,
    Hovered,
    LinearFilter,
    Mesh,
    MeshBasicMaterial,
    MovementMode,
    Object3D,
    PanelDocument,
    PanelUI,
    PlaneGeometry,
    RayInteractable,
    SessionMode,
    SRGBColorSpace,
    Vector3,
    World,
    createSystem,
} from "@iwsdk/core";
// @iwsdk/core doesn't re-export Sprite — imported directly from three, same as
// CalibrationSystem.ts/TextBatch.ts already do for THREE APIs outside its re-export surface.
import { Sprite, SpriteMaterial } from "three";

// Must be set before any scene classes are constructed.
import { Scene3D } from "../shared/Scene3D";
Scene3D.xrMode = true;

import { loadManifest } from "../shared/UIImage";
import { KeysPlayerScene3D } from "../shared/KeysPlayerScene3D";
import { MEASURED_KEY_GEOMETRY } from "../shared/KeyShapes";
import { FretPlayerScene3D } from "../shared/FretPlayerScene3D";
import { resolveNotesForDifficulty } from "../shared/DifficultyResolve";
import { SongPlayer } from "../shared/SongPlayer";
import { CountdownTimer } from "../shared/CountdownTimer";
import { CalibrationSystem } from "./CalibrationSystem";
import { XRSongLibrary } from "./XRSongLibrary";
import { loadAllSources, type SourcedEntry } from "../shared/SongSource";
import { debugLog, debugOn } from "../shared/DebugLog";
import { XRPreScene } from "./XRPreScene";
import { XRTunerScene } from "./XRTunerScene";
import { XRSetupInfoScene } from "./XRSetupInfoScene";
import { XRSetupAlertScene, type SetupAlert } from "./XRSetupAlertScene";
import { headsetProfile } from "../shared/HeadsetProfile";
import { XRSetupScene, XR_MIN_RMS, type SetupContext } from "./XRSetupScene";
import { showMicSiteBlockedToast, showMidiSiteBlockedToast } from "./MicPermission";
import { XRActiveScene } from "./XRActiveScene";
import { XRSettingsScene } from "./XRSettingsScene";
import { loadSavedInput, loadSettings, type Settings } from "../shared/Settings";
import { micSource } from "../shared/MicSource";
import { midiSource } from "../shared/MidiSource";
import { MidiScoring } from "../shared/MidiNoteAdapter";
import { MicTrackWatch, MonoPlayScoring } from "../shared/MonoPlayScoring";
import { chordEvents, ChordScorer } from "../shared/ChordCheck";
import { ChordRunRecorder } from "../shared/ChordDebug";
import { stringedTargets } from "../shared/MonoNoteAdapter";
import { MonoRunRecorder } from "../shared/MonoRunRecording";
import { tunerMinHz } from "../shared/TunerMachine";
import { permissionState } from "../shared/PermissionState";
import { NoteFramePipeline } from "../shared/NoteFramePipeline";
import { HeardKeys } from "../shared/HeardKeys";
import { PolyphonAdapter } from "../shared/PolyphonAdapter";
import { POLYPHON_LATENCY, polyphonConfigFromParams, polyphonOffsetFromParams } from "../shared/PolyphonConfig";
import { fromHex } from "../shared/UIColor";
import type {
    SongStructure, SongKeyboardNotes, SongInstrumentNotes, SongSection, SongInfo,
} from "../shared/SongFormat";

// ── In-headset debug console (permanent dev tooling, flagged) ───────────────
// Mirrors console.log/warn/error + uncaught errors onto a canvas plane in the
// scene so they're readable in-headset without chrome://inspect/USB, which
// has proven unreliable. Plain CanvasTexture, not uikit — deliberately
// independent of anything it might be used to debug. See the
// "Debugging JS console from Quest Browser on PC" lesson.
const DEBUG_CONSOLE_ENABLED = debugOn('console');

const debugLines: string[] = [];
const DEBUG_MAX_LINES = 22;
let debugRedraw: (() => void) | null = null;

function pushDebugLine(prefix: string, args: unknown[]): void {
    const text = prefix + args.map(a => {
        if (typeof a === 'string') return a;
        if (a instanceof Error) return `${a.name}: ${a.message}`;
        try { return JSON.stringify(a); } catch { return String(a); }
    }).join(' ');
    for (const line of text.match(/.{1,54}/g) ?? [text]) debugLines.push(line);
    while (debugLines.length > DEBUG_MAX_LINES) debugLines.shift();
    debugRedraw?.();
}

if (DEBUG_CONSOLE_ENABLED) {
    const _origLog   = console.log.bind(console);
    const _origWarn  = console.warn.bind(console);
    const _origError = console.error.bind(console);
    console.log   = (...args: unknown[]) => { _origLog(...args);   pushDebugLine('',    args); };
    console.warn  = (...args: unknown[]) => { _origWarn(...args);  pushDebugLine('[W] ', args); };
    console.error = (...args: unknown[]) => { _origError(...args); pushDebugLine('[E] ', args); };
    window.addEventListener('error', (e) => {
        pushDebugLine('[ERR] ', [e.message, `${e.filename}:${e.lineno}`]);
    });
    window.addEventListener('unhandledrejection', (e) => {
        pushDebugLine('[REJ] ', [String(e.reason)]);
    });
}

// ── Asset paths ───────────────────────────────────────────────────────────────

const ATLAS_URL = `${import.meta.env.BASE_URL}UISheet0.png`;

const IMAGE_MANIFEST_URL = `${import.meta.env.BASE_URL}ImageManifest.json`;

// ── Panel billboard ───────────────────────────────────────────────────────────
let PANEL_BILLBOARD_LOW_OFFSET  = 0.375;
let PANEL_BILLBOARD_HIGH_OFFSET = 0.375;
let PANEL_PITCH_TWEEN_SECS      = 0.5;
// Continuous damping, not a from/to/duration tween like pitch — yaw's target moves every
// frame while dragging, so there's no fixed endpoint to ease toward. Lower = snappier.
let PANEL_YAW_SMOOTH_TIME       = 0.06;

// ── IWSDK HighwaySystem ───────────────────────────────────────────────────────

class HighwaySystem extends createSystem({}) {
    private lastCountdownN: number | undefined = undefined;

    private isGrabbed        = false;
    private grabPointerId: number | null = null;
    private panelPos!: Vector3;
    private headPos!: Vector3;
    private pitchCurrent      = 0;
    private pitchTarget       = 0;
    private pitchAnimProgress = 1;
    private pitchAnimFrom     = 0;
    private yawCurrent        = 0;
    private yawTarget         = 0;

    // Guitar/Bass highway grab bar — position via IWSDK DistanceGrabbable,
    // yaw-only billboard while grabbed (no pitch snap — the volume always
    // stays upright with the ground plane).
    private guitarIsGrabbed = false;
    private guitarGrabPointerId: number | null = null;
    private guitarBarPos!: Vector3;
    private guitarYawCurrent = 0;
    private guitarYawTarget  = 0;

    init(): void {
        this.panelPos     = new Vector3();
        this.headPos      = new Vector3();
        this.guitarBarPos = new Vector3();

        // Real pointer events, not a per-frame poll + isolated raycast against grabBarHit
        // alone (that had no concept of the panel in front of it occluding the hit).
        const grabBarHit = this.world.globals.grabBarHit as Mesh | undefined;
        grabBarHit?.addEventListener('pointerdown', (e) => {
            this.isGrabbed     = true;
            this.grabPointerId = e.pointerId ?? null;
            (this.input.multiPointers.left  as unknown as { ray: { visual: { enabled: boolean } } }).ray.visual.enabled = false;
            (this.input.multiPointers.right as unknown as { ray: { visual: { enabled: boolean } } }).ray.visual.enabled = false;
        });
        grabBarHit?.addEventListener('pointerup', (e) => {
            if (e.pointerId !== this.grabPointerId) return;
            this.isGrabbed     = false;
            this.grabPointerId = null;
            (this.input.multiPointers.left  as unknown as { ray: { visual: { enabled: boolean } } }).ray.visual.enabled = true;
            (this.input.multiPointers.right as unknown as { ray: { visual: { enabled: boolean } } }).ray.visual.enabled = true;
        });

        const guitarGrabBarHit = this.world.globals.guitarGrabBarHit as Mesh | undefined;
        guitarGrabBarHit?.addEventListener('pointerdown', (e) => {
            this.guitarIsGrabbed     = true;
            this.guitarGrabPointerId = e.pointerId ?? null;
            (this.input.multiPointers.left  as unknown as { ray: { visual: { enabled: boolean } } }).ray.visual.enabled = false;
            (this.input.multiPointers.right as unknown as { ray: { visual: { enabled: boolean } } }).ray.visual.enabled = false;
        });
        guitarGrabBarHit?.addEventListener('pointerup', (e) => {
            if (e.pointerId !== this.guitarGrabPointerId) return;
            this.guitarIsGrabbed     = false;
            this.guitarGrabPointerId = null;
            // Persist the grabbed pose (snapping yaw to its target) so the next song reuses it.
            guitarGrabBarHit.rotation.y = this.guitarYawCurrent = this.guitarYawTarget;
            (this.world.globals.saveGuitarCalibration as (() => void) | undefined)?.();
            (this.input.multiPointers.left  as unknown as { ray: { visual: { enabled: boolean } } }).ray.visual.enabled = true;
            (this.input.multiPointers.right as unknown as { ray: { visual: { enabled: boolean } } }).ray.visual.enabled = true;
        });

        // Placement/load sets the bar's yaw directly; without this the damping in update()
        // would rotate it back to the stale target from the last grab (or 0).
        this.world.globals.syncGuitarBarYaw = (): void => {
            const yaw = guitarGrabBarHit?.rotation.y ?? 0;
            this.guitarYawCurrent = yaw;
            this.guitarYawTarget  = yaw;
        };
    }

    update(delta: number, _time: number): void {
        (this.world.globals.tunerTick as (() => void) | undefined)?.();

        // ── Highway scene — only when a song is loaded ────────────────────────
        const scene = this.world.globals.highwayScene as KeysPlayerScene3D | FretPlayerScene3D | undefined;
        if (scene) {
            type RollbackState = { from: number; to: number; startMs: number };
            const rollback = this.world.globals.rollbackState as RollbackState | undefined;
            if (rollback) {
                const elapsed  = (performance.now() - rollback.startMs) / 1000;
                const progress = Math.min(elapsed / 0.8, 1);
                const eased    = 1 - Math.pow(1 - progress, 3);
                scene.currentSecond = rollback.from + (rollback.to - rollback.from) * eased;
                if (progress >= 1) this.world.globals.rollbackState = undefined;
            } else {
                const songPlayer = this.world.globals.songPlayer as SongPlayer | undefined;
                if (songPlayer) {
                    scene.currentSecond = songPlayer.currentSecond;
                } else {
                    scene.currentSecond += delta;
                }
            }
            (this.world.globals.keysScoreTick as (() => void) | undefined)?.();
            (this.world.globals.monoScoreTick as (() => void) | undefined)?.();
            scene.draw(delta);

            // Guitar volume "scrolls": the fret window FretCamera would pan a
            // desktop camera to is instead applied as a content offset, since the
            // HMD owns the real camera in XR. See FretPlayerScene3D.contentOffsetX.
            if (scene instanceof FretPlayerScene3D) {
                const guitarContentNode = this.world.globals.guitarContentNode as Object3D | undefined;
                if (guitarContentNode) guitarContentNode.position.x = scene.contentOffsetX;
            }
        }

        // ── Countdown overlay ─────────────────────────────────────────────────
        const countdownN    = this.world.globals.countdownN    as number | undefined;
        const countdownMesh = this.world.globals.countdownMesh as Mesh   | undefined;
        if (countdownMesh) {
            if (countdownN !== undefined && countdownN !== this.lastCountdownN) {
                this.lastCountdownN = countdownN;
                const cv  = this.world.globals.countdownCanvas as HTMLCanvasElement;
                const tex = this.world.globals.countdownTex    as CanvasTexture;
                const ctx = cv.getContext('2d')!;
                ctx.clearRect(0, 0, cv.width, cv.height);
                ctx.beginPath();
                ctx.arc(cv.width / 2, cv.height / 2, cv.width * 0.38, 0, Math.PI * 2);
                ctx.fillStyle = 'rgba(0,0,0,0.45)';
                ctx.fill();
                ctx.font         = `bold ${Math.round(cv.height * 0.55)}px sans-serif`;
                ctx.fillStyle    = '#ffffff';
                ctx.textAlign    = 'center';
                ctx.textBaseline = 'middle';
                ctx.shadowColor  = 'rgba(0,0,0,0.7)';
                ctx.shadowBlur   = 24;
                ctx.fillText(String(countdownN), cv.width / 2, cv.height / 2);
                tex.needsUpdate = true;
                countdownMesh.visible = true;
            } else if (countdownN === undefined && this.lastCountdownN !== undefined) {
                this.lastCountdownN = undefined;
                countdownMesh.visible = false;
            }
        }

        // Fires every frame regardless of which panel is currently showing — every
        // uikit panel's live per-frame content (Play HUD's seek/time/icon, etc.)
        // relies on this running unconditionally.
        (this.world.globals.updateActivePanel as (() => void) | undefined)?.();

        // Hide hand-tracking visuals while playing (player sees the fretboard without their
        // own hand models in the way); restored the instant a ray/hand hovers any panel via
        // IWSDK's Hovered tag — free component lookups, not a new raycast.
        const songPlayer          = this.world.globals.songPlayer          as SongPlayer | undefined;
        const settingsPanelEntity = this.world.globals.settingsPanelEntity as Entity     | undefined;
        const preScenePanelEntity = this.world.globals.preScenePanelEntity as Entity     | undefined;
        const playPanelEntity     = this.world.globals.playPanelEntity     as Entity     | undefined;
        const hoveringPanel =
            !!settingsPanelEntity?.hasComponent(Hovered) ||
            !!preScenePanelEntity?.hasComponent(Hovered) ||
            !!playPanelEntity?.hasComponent(Hovered);

        if (songPlayer?.isPlaying && !hoveringPanel) {
            // Forced every frame, not just once: IWSDK's own InputSystem resets
            // visual.model.visible = isPrimary every frame for connected input
            // sources, unconditionally, so a one-shot false gets silently
            // overwritten the next frame.
            const leftHandVisual  = this.input.visualAdapters.hand.left.visual;
            const rightHandVisual = this.input.visualAdapters.hand.right.visual;
            if (leftHandVisual)  leftHandVisual.model.visible = false;
            if (rightHandVisual) rightHandVisual.model.visible = false;
        }

        // ── Billboard (isGrabbed maintained by real pointerdown/pointerup listeners set up
        // in init(), not polled here) ──────────────────────────────────────────
        const grabBarHit = this.world.globals.grabBarHit as Mesh | undefined;
        if (grabBarHit) {
            if (this.isGrabbed) {
                grabBarHit.getWorldPosition(this.panelPos);
                this.player.head.getWorldPosition(this.headPos);
                this.yawTarget = Math.atan2(
                    this.headPos.x - this.panelPos.x,
                    this.headPos.z - this.panelPos.z,
                );

                const panelCenterY = this.panelPos.y + 0.169;
                const headY = this.headPos.y;
                const newTarget = panelCenterY > headY + PANEL_BILLBOARD_HIGH_OFFSET ?  Math.PI / 6
                                : panelCenterY < headY - PANEL_BILLBOARD_LOW_OFFSET  ? -Math.PI / 6
                                : 0;
                if (newTarget !== this.pitchTarget) {
                    this.pitchAnimFrom     = this.pitchCurrent;
                    this.pitchTarget       = newTarget;
                    this.pitchAnimProgress = 0;
                }
            }

            // Damps toward yawTarget continuously, not gated on isGrabbed — same as pitch's
            // tween below, this keeps settling into place for a moment after release too,
            // instead of freezing instantly the moment the trigger comes up.
            const twoPi = Math.PI * 2;
            let yawDelta = this.yawTarget - this.yawCurrent;
            yawDelta = ((yawDelta + Math.PI) % twoPi + twoPi) % twoPi - Math.PI;
            if (Math.abs(yawDelta) > 0.0001) {
                this.yawCurrent += yawDelta * (1 - Math.exp(-delta / PANEL_YAW_SMOOTH_TIME));
                grabBarHit.rotation.y = this.yawCurrent;
            }

            if (this.pitchAnimProgress < 1) {
                this.pitchAnimProgress = Math.min(1, this.pitchAnimProgress + delta / PANEL_PITCH_TWEEN_SECS);
                const eased = 1 - Math.pow(2, -10 * this.pitchAnimProgress);
                this.pitchCurrent     = this.pitchAnimFrom + (this.pitchTarget - this.pitchAnimFrom) * eased;
                grabBarHit.rotation.x = this.pitchCurrent;
            }
        }

        // ── Guitar highway grab bar: grab + yaw-only billboard (no pitch snap — ──
        // the volume always stays upright with the ground plane). guitarIsGrabbed is
        // maintained by real pointerdown/pointerup listeners set up in init(). ───────
        const guitarGrabBarHit = this.world.globals.guitarGrabBarHit as Mesh | undefined;
        if (guitarGrabBarHit && guitarGrabBarHit.visible) {
            if (this.guitarIsGrabbed) {
                guitarGrabBarHit.getWorldPosition(this.guitarBarPos);
                this.player.head.getWorldPosition(this.headPos);
                this.guitarYawTarget = Math.atan2(
                    this.headPos.x - this.guitarBarPos.x,
                    this.headPos.z - this.guitarBarPos.z,
                );
            }

            const twoPi = Math.PI * 2;
            let guitarYawDelta = this.guitarYawTarget - this.guitarYawCurrent;
            guitarYawDelta = ((guitarYawDelta + Math.PI) % twoPi + twoPi) % twoPi - Math.PI;
            if (Math.abs(guitarYawDelta) > 0.0001) {
                this.guitarYawCurrent += guitarYawDelta * (1 - Math.exp(-delta / PANEL_YAW_SMOOTH_TIME));
                guitarGrabBarHit.rotation.y = this.guitarYawCurrent;
            }
        }

    }
}

// ── Bootstrap ─────────────────────────────────────────────────────────────────

const assets: AssetManifest = {
    atlas: { url: ATLAS_URL, type: AssetType.Texture },
};

World.create(document.getElementById("scene-container") as HTMLDivElement, {
    assets,
    xr: {
        sessionMode: SessionMode.ImmersiveAR,
        offer: "always",
        features: { handTracking: true, layers: true },
    },
    features: {
        locomotion: false,
        grabbing: true,
        physics: false,
        sceneUnderstanding: true,
        environmentRaycast: false,
    },
}).then(async (world) => {
    const texture = AssetManager.getTexture("atlas") ?? (() => {
        const canvas = document.createElement('canvas');
        canvas.width = 64; canvas.height = 64;
        const ctx = canvas.getContext('2d')!;
        ctx.fillStyle = '#888888';
        ctx.fillRect(0, 0, 64, 64);
        console.warn('[XRProto] Atlas texture failed to load — using fallback grey square');
        return new CanvasTexture(canvas);
    })();

    const fetchJson = <T>(url: string): Promise<T> =>
        fetch(url).then(r => {
            if (!r.ok) throw new Error(`HTTP ${r.status} fetching ${url}`);
            const ct = r.headers.get('content-type') ?? '';
            if (!ct.includes('json')) throw new Error(`Expected JSON, got ${ct} from ${url}`);
            return r.json() as Promise<T>;
        });

    const [sourcedEntries] = await Promise.all([
        loadAllSources(loadSettings().remoteServerUrl),
        loadManifest(IMAGE_MANIFEST_URL),
    ]);

    // ── Anchor ────────────────────────────────────────────────────────────────
    const anchor = new Object3D();
    anchor.scale.setScalar(0.003);
    anchor.position.set(-0.45, 0.8, -0.5);
    const anchorEntity = world.createTransformEntity(anchor, {
        parent: world.sceneEntity,
        persistent: true,
    });
    world.globals.anchor = anchor;

    // ── In-headset debug console mesh — fixed world position (not parented to ──
    // the grab bar) so it's always in the same, predictable spot regardless of
    // where the panel has been moved. See pushDebugLine() above.
    if (DEBUG_CONSOLE_ENABLED) {
        const debugCanvas = document.createElement('canvas');
        debugCanvas.width  = 640;
        debugCanvas.height = 480;
        const debugCtx = debugCanvas.getContext('2d')!;
        const debugTex = new CanvasTexture(debugCanvas);
        const debugMesh = new Mesh(
            new PlaneGeometry(0.5, 0.375),
            new MeshBasicMaterial({ map: debugTex, transparent: true }),
        );
        debugMesh.position.set(0.25, 1.55, -0.6);
        world.createTransformEntity(debugMesh, { parent: world.sceneEntity, persistent: true });
        debugRedraw = () => {
            debugCtx.fillStyle = 'rgba(0, 0, 0, 0.85)';
            debugCtx.fillRect(0, 0, debugCanvas.width, debugCanvas.height);
            debugCtx.font = '16px monospace';
            debugCtx.fillStyle = '#00ff66';
            debugCtx.textBaseline = 'top';
            debugLines.forEach((line, i) => debugCtx.fillText(line, 6, 6 + i * 20));
            debugTex.needsUpdate = true;
        };
        debugRedraw();
    }

    // ── Countdown overlay (Keys) ──────────────────────────────────────────────
    // world.globals.countdown{Mesh,Canvas,Tex} are generic — HighwaySystem just
    // draws into whichever the active loadSong() branch points them at. Guitar's
    // own countdown mesh is created below, once guitarGrabBarEntity exists.
    const keysCountdownCanvas = document.createElement('canvas');
    keysCountdownCanvas.width  = 512;
    keysCountdownCanvas.height = 512;
    const keysCountdownTex  = new CanvasTexture(keysCountdownCanvas);
    const keysCountdownMesh = new Mesh(
        new PlaneGeometry(50, 50),
        new MeshBasicMaterial({ map: keysCountdownTex, transparent: true }),
    );
    keysCountdownMesh.position.set(204, 125, -100);
    keysCountdownMesh.visible = false;
    world.createTransformEntity(keysCountdownMesh, { parent: anchorEntity, persistent: true });

    // ── Calibration hint label (world-space, follows the tracked hand/controller) ──────
    // Sprite (auto-billboards to the camera), unlike the countdown mesh above which just
    // sits at a fixed anchor-relative spot. Parented to world.sceneEntity (true world root,
    // not anchorEntity) since CalibrationSystem positions it from tipPosition()'s raw
    // world-space coordinates — meaningless relative to the highway's own anchor transform.
    function buildHintTexture(text: string): { tex: CanvasTexture; aspect: number } {
        const canvas = document.createElement('canvas');
        const font = 'bold 48px sans-serif';
        const measureCtx = canvas.getContext('2d')!;
        measureCtx.font = font;
        const padding = 40;
        canvas.width  = Math.ceil(measureCtx.measureText(text).width) + padding * 2;
        canvas.height = 200;

        const ctx = canvas.getContext('2d')!;
        const r = 24;
        ctx.beginPath();
        ctx.moveTo(r, 0);
        ctx.lineTo(canvas.width - r, 0);
        ctx.arcTo(canvas.width, 0, canvas.width, r, r);
        ctx.lineTo(canvas.width, canvas.height - r);
        ctx.arcTo(canvas.width, canvas.height, canvas.width - r, canvas.height, r);
        ctx.lineTo(r, canvas.height);
        ctx.arcTo(0, canvas.height, 0, canvas.height - r, r);
        ctx.lineTo(0, r);
        ctx.arcTo(0, 0, r, 0, r);
        ctx.closePath();
        ctx.fillStyle = '#0a0a0a'; // matches every other XR panel's background
        ctx.fill();

        ctx.font         = font;
        ctx.fillStyle    = '#ffffff';
        ctx.textAlign    = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, canvas.width / 2, canvas.height / 2);

        const tex = new CanvasTexture(canvas);
        tex.generateMipmaps = false;
        tex.minFilter = LinearFilter;
        // CanvasTexture defaults to NoColorSpace — without this, dark canvas colors get
        // sRGB-encoded a second time on output and render much lighter than drawn.
        tex.colorSpace = SRGBColorSpace;
        return { tex, aspect: canvas.width / canvas.height };
    }

    // Four presets — hand/controller x left/right — covering every combination
    // CalibrationSystem needs, each still built once and never resized afterward.
    const calHintPresets = {
        handLeft:        buildHintTexture('Move hand just above leftmost key and pinch'),
        handRight:       buildHintTexture('Move hand just above rightmost key and pinch'),
        controllerLeft:  buildHintTexture('Move controller just above leftmost key and pull trigger'),
        controllerRight: buildHintTexture('Move controller just above rightmost key and pull trigger'),
    };

    const calHintSprite = new Sprite(
        new SpriteMaterial({ map: calHintPresets.handLeft.tex, transparent: true, depthTest: false }),
    );
    // center.set(0.5, 0) anchors at bottom-center so the label sits above whatever world
    // position it's placed at.
    calHintSprite.center.set(0.5, 0);
    calHintSprite.visible = false;
    world.createTransformEntity(calHintSprite, { parent: world.sceneEntity, persistent: true });
    world.globals.calHintSprite  = calHintSprite;
    world.globals.calHintPresets = calHintPresets;

    const grabBarCanvas = document.createElement('canvas');
    grabBarCanvas.width  = 200;
    grabBarCanvas.height = 32;
    const gbCtx = grabBarCanvas.getContext('2d')!;
    const W = grabBarCanvas.width, H = grabBarCanvas.height, gbR = 5;
    gbCtx.fillStyle = 'rgba(255,255,255,0.85)';
    gbCtx.beginPath();
    gbCtx.moveTo(gbR, 0);
    gbCtx.lineTo(W - gbR, 0);
    gbCtx.arc(W - gbR, gbR,     gbR, -Math.PI / 2, 0);
    gbCtx.lineTo(W, H - gbR);
    gbCtx.arc(W - gbR, H - gbR, gbR, 0,            Math.PI / 2);
    gbCtx.lineTo(gbR, H);
    gbCtx.arc(gbR,     H - gbR, gbR, Math.PI / 2,  Math.PI);
    gbCtx.lineTo(0, gbR);
    gbCtx.arc(gbR,     gbR,     gbR, Math.PI,       3 * Math.PI / 2);
    gbCtx.closePath();
    gbCtx.fill();

    const grabBarHit = new Mesh(
        new PlaneGeometry(0.2, 0.04),
        new MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
    );
    grabBarHit.rotation.order = 'YXZ';
    grabBarHit.position.set(0.25, 1.131, -0.6);
    const grabBarEntity = world.createTransformEntity(grabBarHit, {
        parent: world.sceneEntity,
        persistent: true,
    });
    grabBarEntity.addComponent(RayInteractable);
    grabBarEntity.addComponent(DistanceGrabbable, {
        rotate: false,
        scale:  false,
        movementMode: MovementMode.MoveAtSource,
    });

    const grabBarVisual = new Mesh(
        new PlaneGeometry(0.08, 0.008),
        new MeshBasicMaterial({ map: new CanvasTexture(grabBarCanvas), transparent: true }),
    );
    world.createTransformEntity(grabBarVisual, {
        parent: grabBarEntity,
        persistent: true,
    });

    // Settings uikit panel — shares the same grabBarEntity-child slot every panel below
    // uses, toggled visible per-screen (see showSettings()/showActiveScene()). Created
    // once, persistent; content is static, wired via setProperties().
    const settingsPanelObj = new Object3D();
    settingsPanelObj.position.set(0, 0.169, 0);
    settingsPanelObj.visible = false;
    // visible=false alone doesn't stop uikit's own click/hover dispatch (confirmed via
    // testing) — pointerEvents defaults to 'none' in ui/settings.uikitml as a second gate.
    const settingsPanelEntity = world.createTransformEntity(settingsPanelObj, {
        parent: grabBarEntity,
        persistent: true,
    });
    // RayInteractable starts absent (panel starts hidden), added/removed by
    // setSettingsPanelInteractive() below to fully exclude it from ray-cursor targets.
    settingsPanelEntity.addComponent(PanelUI, {
        config: `${import.meta.env.BASE_URL}ui/settings.json`,
        maxWidth: 0.4,
        maxHeight: 0.3,
    });
    world.globals.settingsPanelObj    = settingsPanelObj;
    world.globals.settingsPanelEntity = settingsPanelEntity;

    // Two gates, both needed (pointerEvents alone still lets the ray cursor snap to the
    // hidden panel): RayInteractable add/remove excludes it from IWSDK's raycast targets;
    // pointerEvents gates uikit's own click/hover dispatch, independently.
    function setSettingsPanelInteractive(enabled: boolean): void {
        if (enabled) {
            if (!settingsPanelEntity.hasComponent(RayInteractable)) {
                settingsPanelEntity.addComponent(RayInteractable);
            }
        } else {
            if (settingsPanelEntity.hasComponent(RayInteractable)) {
                settingsPanelEntity.removeComponent(RayInteractable);
            }
        }
        const doc = settingsPanelEntity.getValue(PanelDocument, 'document') as
            { rootElement: { setProperties: (p: Record<string, unknown>) => void } } | null;
        doc?.rootElement.setProperties({ pointerEvents: enabled ? 'auto' : 'none' });
    }
    setSettingsPanelInteractive(false);
    // Exposed so CalibrationSystem._showPanel() can fully disable this panel (not just
    // hide it) when it's the sibling being displaced — see the "Hiding a `PanelUI`
    // panel needs two separate gates, not just `visible = false`" lesson.
    world.globals.setSettingsPanelInteractive = setSettingsPanelInteractive;

    // ── Song/PreScene uikit panel (next screen-by-screen migration step after
    // Settings) ───────────────────────────────────────────────────────────────
    // Same slot/pattern as settingsPanelObj above — dedicated, always-mounted
    // entity per screen (decided over a shared/swappable single entity; see the
    // migration plan notes) rather than something novel.
    const preScenePanelObj = new Object3D();
    preScenePanelObj.position.set(0, 0.169, 0);
    preScenePanelObj.visible = false;
    const preScenePanelEntity = world.createTransformEntity(preScenePanelObj, {
        parent: grabBarEntity,
        persistent: true,
    });
    preScenePanelEntity.addComponent(PanelUI, {
        config: `${import.meta.env.BASE_URL}ui/song.json`,
        maxWidth: 0.4,
        maxHeight: 0.3,
    });
    world.globals.preScenePanelObj    = preScenePanelObj;
    world.globals.preScenePanelEntity = preScenePanelEntity;

    function setPreScenePanelInteractive(enabled: boolean): void {
        if (enabled) {
            if (!preScenePanelEntity.hasComponent(RayInteractable)) {
                preScenePanelEntity.addComponent(RayInteractable);
            }
        } else {
            if (preScenePanelEntity.hasComponent(RayInteractable)) {
                preScenePanelEntity.removeComponent(RayInteractable);
            }
        }
        const doc = preScenePanelEntity.getValue(PanelDocument, 'document') as
            { rootElement: { setProperties: (p: Record<string, unknown>) => void } } | null;
        doc?.rootElement.setProperties({ pointerEvents: enabled ? 'auto' : 'none' });
    }
    setPreScenePanelInteractive(false);
    world.globals.setPreScenePanelInteractive = setPreScenePanelInteractive;

    // ── Play HUD uikit panel (third screen-by-screen migration step) ────────────
    // Same slot/pattern as settingsPanelObj/preScenePanelObj above.
    const playPanelObj = new Object3D();
    playPanelObj.position.set(0, 0.169, 0);
    playPanelObj.visible = false;
    const playPanelEntity = world.createTransformEntity(playPanelObj, {
        parent: grabBarEntity,
        persistent: true,
    });
    playPanelEntity.addComponent(PanelUI, {
        config: `${import.meta.env.BASE_URL}ui/play.json`,
        maxWidth: 0.4,
        maxHeight: 0.3,
    });
    world.globals.playPanelObj    = playPanelObj;
    world.globals.playPanelEntity = playPanelEntity;

    function setPlayPanelInteractive(enabled: boolean): void {
        if (enabled) {
            if (!playPanelEntity.hasComponent(RayInteractable)) {
                playPanelEntity.addComponent(RayInteractable);
            }
        } else {
            if (playPanelEntity.hasComponent(RayInteractable)) {
                playPanelEntity.removeComponent(RayInteractable);
            }
        }
        const doc = playPanelEntity.getValue(PanelDocument, 'document') as
            { rootElement: { setProperties: (p: Record<string, unknown>) => void } } | null;
        doc?.rootElement.setProperties({ pointerEvents: enabled ? 'auto' : 'none' });
    }
    setPlayPanelInteractive(false);
    world.globals.setPlayPanelInteractive = setPlayPanelInteractive;

    // Library uikit panel — same slot/pattern as settingsPanelObj/preScenePanelObj/playPanelObj,
    // but sized 1m x 0.525m (not the standard 0.4m x 0.3m) for the 3-column song grid.
    // Y offset is NOT the shared 0.169 — that's tuned so a 0.3m-tall panel's bottom edge sits
    // 0.019m above the grab bar; reusing it here would push this taller panel's bottom edge
    // below the bar. Solved for the same 0.019m gap instead: 0.019 + 0.525/2 = 0.2815.
    const libraryPanelObj = new Object3D();
    libraryPanelObj.position.set(0, 0.2815, 0);
    libraryPanelObj.visible = false;
    const libraryPanelEntity = world.createTransformEntity(libraryPanelObj, {
        parent: grabBarEntity,
        persistent: true,
    });
    libraryPanelEntity.addComponent(PanelUI, {
        config: `${import.meta.env.BASE_URL}ui/library.json`,
        maxWidth: 1.0,
        maxHeight: 0.525,
    });
    world.globals.libraryPanelObj    = libraryPanelObj;
    world.globals.libraryPanelEntity = libraryPanelEntity;

    function setLibraryPanelInteractive(enabled: boolean): void {
        if (enabled) {
            if (!libraryPanelEntity.hasComponent(RayInteractable)) {
                libraryPanelEntity.addComponent(RayInteractable);
            }
        } else {
            if (libraryPanelEntity.hasComponent(RayInteractable)) {
                libraryPanelEntity.removeComponent(RayInteractable);
            }
        }
        const doc = libraryPanelEntity.getValue(PanelDocument, 'document') as
            { rootElement: { setProperties: (p: Record<string, unknown>) => void } } | null;
        doc?.rootElement.setProperties({ pointerEvents: enabled ? 'auto' : 'none' });
    }
    setLibraryPanelInteractive(false);
    world.globals.setLibraryPanelInteractive = setLibraryPanelInteractive;

    // Calibration/fine-tune-reposition uikit panel — standard 0.4m x 0.3m size, standard
    // 0.169 center offset (no Library-style recompute needed). CalibrationSystem is a
    // separately-registered ECS system, not a plain class index.ts instantiates directly,
    // so it reads calibrationPanelEntity / calls setCalibrationPanelInteractive via
    // world.globals instead — same convention as setGuitarHighwayScale.
    const calibrationPanelObj = new Object3D();
    calibrationPanelObj.position.set(0, 0.169, 0);
    calibrationPanelObj.visible = false;
    const calibrationPanelEntity = world.createTransformEntity(calibrationPanelObj, {
        parent: grabBarEntity,
        persistent: true,
    });
    calibrationPanelEntity.addComponent(PanelUI, {
        config: `${import.meta.env.BASE_URL}ui/calibration.json`,
        maxWidth: 0.4,
        maxHeight: 0.3,
    });
    world.globals.calibrationPanelObj    = calibrationPanelObj;
    world.globals.calibrationPanelEntity = calibrationPanelEntity;

    function setCalibrationPanelInteractive(enabled: boolean): void {
        if (enabled) {
            if (!calibrationPanelEntity.hasComponent(RayInteractable)) {
                calibrationPanelEntity.addComponent(RayInteractable);
            }
        } else {
            if (calibrationPanelEntity.hasComponent(RayInteractable)) {
                calibrationPanelEntity.removeComponent(RayInteractable);
            }
        }
        const doc = calibrationPanelEntity.getValue(PanelDocument, 'document') as
            { rootElement: { setProperties: (p: Record<string, unknown>) => void } } | null;
        doc?.rootElement.setProperties({ pointerEvents: enabled ? 'auto' : 'none' });
    }
    setCalibrationPanelInteractive(false);
    world.globals.setCalibrationPanelInteractive = setCalibrationPanelInteractive;

    // The Setup stack draws as whole groups (Setup, dim, modal) so view angle can't reorder them.
    // Setup uikit panel (Input choice and card), fixed 0.4m x 0.3m like the panels above.
    const setupPanelObj = new Group();
    setupPanelObj.renderOrder = 0;
    setupPanelObj.position.set(0, 0.169, 0);
    setupPanelObj.visible = false;
    const setupPanelEntity = world.createTransformEntity(setupPanelObj, {
        parent: grabBarEntity,
        persistent: true,
    });
    setupPanelEntity.addComponent(PanelUI, {
        config: `${import.meta.env.BASE_URL}ui/setup.json`,
        maxWidth: 0.4,
        maxHeight: 0.3,
    });

    function setSetupPanelInteractive(enabled: boolean): void {
        if (enabled) {
            if (!setupPanelEntity.hasComponent(RayInteractable)) {
                setupPanelEntity.addComponent(RayInteractable);
            }
        } else {
            if (setupPanelEntity.hasComponent(RayInteractable)) {
                setupPanelEntity.removeComponent(RayInteractable);
            }
        }
        const doc = setupPanelEntity.getValue(PanelDocument, 'document') as
            { rootElement: { setProperties: (p: Record<string, unknown>) => void } } | null;
        doc?.rootElement.setProperties({ pointerEvents: enabled ? 'auto' : 'none' });
    }
    setSetupPanelInteractive(false);
    orderPanel(setupPanelEntity, 0);

    // PanelUISystem scales a document up to fit maxWidth x maxHeight, so modals set maxWidth to their own width.
    // The UIKitDocument is itself a Group, so draw order must be set on it, not on the wrapper above it.
    function orderPanel(entity: ReturnType<typeof world.createTransformEntity>, order: number): void {
        const poll = (): void => {
            const doc = entity.getValue(PanelDocument, 'document') as Group | null;
            if (doc) { doc.renderOrder = order; return; }
            setTimeout(poll, 100);
        };
        poll();
    }

    // Dim layer between Setup (z 0) and the modals over it (z 0.015). A separate panel gives it its own world depth.
    const setupScrimObj = new Group();
    setupScrimObj.renderOrder = 1;
    setupScrimObj.position.set(0, 0.169, 0.004);
    setupScrimObj.visible = false;
    const setupScrimEntity = world.createTransformEntity(setupScrimObj, {
        parent: grabBarEntity,
        persistent: true,
    });
    setupScrimEntity.addComponent(PanelUI, {
        config: `${import.meta.env.BASE_URL}ui/setup-scrim.json`,
        maxWidth: 0.4,
        maxHeight: 0.3,
    });

    // External mic info modal over Setup, same slot as the tuner modal.
    const infoPanelObj = new Group();
    infoPanelObj.renderOrder = 2;
    infoPanelObj.position.set(0, 0.169, 0.015);
    infoPanelObj.visible = false;
    const infoPanelEntity = world.createTransformEntity(infoPanelObj, {
        parent: grabBarEntity,
        persistent: true,
    });
    infoPanelEntity.addComponent(PanelUI, {
        config: `${import.meta.env.BASE_URL}ui/setup-info.json`,
        maxWidth: 0.28,
        maxHeight: 0.3,
    });

    function setInfoPanelInteractive(enabled: boolean): void {
        if (enabled) {
            if (!infoPanelEntity.hasComponent(RayInteractable)) infoPanelEntity.addComponent(RayInteractable);
        } else if (infoPanelEntity.hasComponent(RayInteractable)) {
            infoPanelEntity.removeComponent(RayInteractable);
        }
        const doc = infoPanelEntity.getValue(PanelDocument, 'document') as
            { rootElement: { setProperties: (p: Record<string, unknown>) => void } } | null;
        doc?.rootElement.setProperties({ pointerEvents: enabled ? 'auto' : 'none' });
    }
    setInfoPanelInteractive(false);
    orderPanel(infoPanelEntity, 2);

    // Fix or Skip and Bluetooth reminder modal over Setup, same slot as the info modal.
    const alertPanelObj = new Group();
    alertPanelObj.position.set(0, 0.169, 0.015);
    alertPanelObj.visible = false;
    const alertPanelEntity = world.createTransformEntity(alertPanelObj, {
        parent: grabBarEntity,
        persistent: true,
    });
    alertPanelEntity.addComponent(PanelUI, {
        config: `${import.meta.env.BASE_URL}ui/setup-alert.json`,
        maxWidth: 0.32,
        maxHeight: 0.3,
    });

    function setAlertPanelInteractive(enabled: boolean): void {
        if (enabled) {
            if (!alertPanelEntity.hasComponent(RayInteractable)) alertPanelEntity.addComponent(RayInteractable);
        } else if (alertPanelEntity.hasComponent(RayInteractable)) {
            alertPanelEntity.removeComponent(RayInteractable);
        }
        const doc = alertPanelEntity.getValue(PanelDocument, 'document') as
            { rootElement: { setProperties: (p: Record<string, unknown>) => void } } | null;
        doc?.rootElement.setProperties({ pointerEvents: enabled ? 'auto' : 'none' });
    }
    setAlertPanelInteractive(false);
    orderPanel(alertPanelEntity, 2);
    orderPanel(setupScrimEntity, 1);

    // Tuner uikit panel — same slot/pattern as the panels above, fixed 0.4m x 0.3m.
    const tunerPanelObj = new Group();
    tunerPanelObj.renderOrder = 2;
    // In front of the Setup panel, which it overlays as a modal.
    tunerPanelObj.position.set(0, 0.169, 0.015);
    tunerPanelObj.visible = false;
    const tunerPanelEntity = world.createTransformEntity(tunerPanelObj, {
        parent: grabBarEntity,
        persistent: true,
    });
    tunerPanelEntity.addComponent(PanelUI, {
        config: `${import.meta.env.BASE_URL}ui/tuner.json`,
        maxWidth: 0.37,
        maxHeight: 0.3,
    });

    function setTunerPanelInteractive(enabled: boolean): void {
        if (enabled) {
            if (!tunerPanelEntity.hasComponent(RayInteractable)) {
                tunerPanelEntity.addComponent(RayInteractable);
            }
        } else {
            if (tunerPanelEntity.hasComponent(RayInteractable)) {
                tunerPanelEntity.removeComponent(RayInteractable);
            }
        }
        const doc = tunerPanelEntity.getValue(PanelDocument, 'document') as
            { rootElement: { setProperties: (p: Record<string, unknown>) => void } } | null;
        doc?.rootElement.setProperties({ pointerEvents: enabled ? 'auto' : 'none' });
    }
    setTunerPanelInteractive(false);
    orderPanel(tunerPanelEntity, 2);

    // ── Guitar/Bass highway grab bar + content-scroll node ──────────────────────
    // Sits "beneath" the fret volume. Grabbing it repositions the whole volume
    // (position handled by IWSDK DistanceGrabbable; yaw billboard is custom, see
    // HighwaySystem.update()). guitarContentNode is the scroll node that
    // FretPlayerScene3D's positionFret offsets each frame — see FretPlayerScene3D.

    const guitarGrabBarHit = new Mesh(
        new PlaneGeometry(0.2, 0.04),
        new MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
    );
    guitarGrabBarHit.rotation.order = 'YXZ';
    guitarGrabBarHit.visible = false;
    const guitarGrabBarEntity = world.createTransformEntity(guitarGrabBarHit, {
        parent: world.sceneEntity,
        persistent: true,
    });
    guitarGrabBarEntity.addComponent(RayInteractable);
    guitarGrabBarEntity.addComponent(DistanceGrabbable, {
        rotate: false,
        scale:  false,
        movementMode: MovementMode.MoveAtSource,
    });

    const guitarGrabBarVisual = new Mesh(
        new PlaneGeometry(0.08, 0.008),
        new MeshBasicMaterial({ map: new CanvasTexture(grabBarCanvas), transparent: true }),
    );
    world.createTransformEntity(guitarGrabBarVisual, {
        parent: guitarGrabBarEntity,
        persistent: true,
    });

    // Fixed real-world gap so the highway sits above the bar rather than around
    // it — same role as every panel's own 0.169 position.y offset. Position is set
    // by CalibrationSystem.applyGuitarHighwayScale() once calibration runs
    // (compensates for Settings.guitarHighwayScale so the gap stays constant
    // regardless of highway size — see that method for the math).
    const guitarContentOffsetNode = new Object3D();
    const guitarContentOffsetEntity = world.createTransformEntity(guitarContentOffsetNode, {
        parent: guitarGrabBarEntity,
        persistent: true,
    });

    // Carries the calibrated content scale (real-world meters per fret-position
    // unit) — kept separate from guitarGrabBarHit so the handle itself (and its
    // visual pill) always stays the same physical size, regardless of scale.
    const guitarScaleNode = new Object3D();
    const guitarScaleEntity = world.createTransformEntity(guitarScaleNode, {
        parent: guitarContentOffsetEntity,
        persistent: true,
    });

    const guitarContentNode = new Object3D();
    const guitarContentEntity = world.createTransformEntity(guitarContentNode, {
        parent: guitarScaleEntity,
        persistent: true,
    });

    // ── Countdown overlay (Guitar) ──────────────────────────────────────────
    // Parented directly to the bar (unscaled — real-world meters), so it
    // inherits the volume's calibrated position/yaw automatically ("shares its
    // pose") without any extra per-frame sync code.
    const guitarCountdownCanvas = document.createElement('canvas');
    guitarCountdownCanvas.width  = 512;
    guitarCountdownCanvas.height = 512;
    const guitarCountdownTex  = new CanvasTexture(guitarCountdownCanvas);
    const guitarCountdownMesh = new Mesh(
        new PlaneGeometry(0.15, 0.15),
        new MeshBasicMaterial({ map: guitarCountdownTex, transparent: true }),
    );
    guitarCountdownMesh.position.set(0, 0.18, 0); // a bit above the highway's ~0.1m top edge
    guitarCountdownMesh.visible = false;
    world.createTransformEntity(guitarCountdownMesh, { parent: guitarGrabBarEntity, persistent: true });

    world.globals.grabBarHit              = grabBarHit;
    world.globals.guitarGrabBarHit        = guitarGrabBarHit;
    world.globals.guitarScaleNode         = guitarScaleNode;
    world.globals.guitarContentOffsetNode = guitarContentOffsetNode;
    world.globals.guitarContentNode       = guitarContentNode;

    // ── App state machine ─────────────────────────────────────────────────────

    let highwayEntity: { dispose(): void } | null = null;

    // Generation token for resumeWithCountdown()'s pending setTimeouts — lets
    // navigating away mid-countdown (e.g. Play HUD's Back-to-Library button)
    // invalidate them, instead of them firing regardless and forcing the user
    // back into Play HUD once the timer elapses. Also hides the in-scene
    // countdown overlay immediately, since HighwaySystem.update() otherwise
    // keeps it visible/updating regardless of which screen is showing.
    const countdown = new CountdownTimer();
    function cancelCountdown(): void {
        countdown.cancel();
        world.globals.countdownN = undefined;
    }
    // Exposed so CalibrationSystem.ts (a separately-registered ECS system,
    // can't reach this closure directly) can cancel a pending countdown too —
    // Play HUD's Reposition button is reachable while one is running, same as
    // the Library/Settings cases above.
    world.globals.cancelCountdown = cancelCountdown;

    // Keys scored from a MIDI keyboard or the mic (Polyphon). One per highway scene, torn down with it.
    let keysScoring: {
        scene: KeysPlayerScene3D; player: SongPlayer; input: 'midi' | 'mic'; live: boolean;
        sweep: () => void; reset: () => void; stop: () => void; last: number;
    } | null = null;

    function stopKeysScoring(): void {
        keysScoring?.stop();
        keysScoring = null;
    }

    // MIDI scores only while a keyboard is connected, the mic only once the detector runs.
    world.globals.keysScoreTick = (): void => {
        const k = keysScoring;
        if (!k) return;
        const state = midiSource.current.state;
        if (k.input === 'midi' ? state !== 'connected' && state !== 'first-note' : !k.live) return;
        const t = k.player.currentSecond;
        // Any seek or rollback jumps the clock, so restart the run.
        if (t < k.last - 0.05 || t > k.last + 1) { k.reset(); k.scene.resetDetection(); }
        k.last = t;
        k.sweep();
    };

    // Guitar/bass scored from the mic. One per highway scene, torn down with it. The mic stays open until the library.
    let monoScoring: { scene: FretPlayerScene3D; tick: () => void; stop: () => void } | null = null;

    function stopMonoScoring(): void {
        monoScoring?.stop();
        monoScoring = null;
    }

    world.globals.monoScoreTick = (): void => monoScoring?.tick();

    function startMonoScoring(songPlayer: SongPlayer, sourced: SourcedEntry, partName: string): void {
        const scene = world.globals.highwayScene;
        const part = sourced.entry.parts.find(p => p.name === partName);
        const offsets = part?.tuningOffsets;
        if (!(scene instanceof FretPlayerScene3D) || !part || !offsets || loadSavedInput(part.type) !== 'mic') {
            stopMonoScoring();
            return;
        }
        if (monoScoring?.scene === scene) return; // same scene after Settings or calibration
        stopMonoScoring();

        const { notes, notesDetected, chords } = scene.detectionState();
        const recorder = debugOn('mono-frames')
            ? new MonoRunRecorder((event, data) => debugLog('mono-frames', event, data))
            : null;
        recorder?.start(notes, offsets);
        const events = chordEvents(notes, chords, offsets);
        const chordRecorder = debugOn('chord-frames') ? new ChordRunRecorder(events) : null;
        const scoring = new MonoPlayScoring({
            targets: stringedTargets(notes, offsets), notesDetected, time: songPlayer,
            grace: () => scene.gracePeriodEndTime,
            chords: new ChordScorer(events, notesDetected, () => scene.gracePeriodEndTime),
            onReset: () => { scene.resetMockDetection(); recorder?.reset(); },
            onTick: (sec, result) => recorder?.tick({ sec, hz: result?.frequency ?? null, grace: scene.gracePeriodEndTime }),
        });

        const open = (): void => {
            // Setup clears the detection floor when it hides, so set it again before opening.
            micSource.setDetection({ minRms: XR_MIN_RMS, minHz: tunerMinHz(offsets) });
            // Play never prompts, since asking from inside XR is Setup's job.
            void permissionState('microphone').then(async perm => {
                if (perm !== 'granted' || monoScoring?.scene !== scene) return;
                const det = await micSource.acquire();
                debugLog('mono-frames', 'xr-mic', { ok: !!det, error: det ? undefined : String(micSource.lastError) });
            });
        };
        const watch = new MicTrackWatch();
        let reported = false;
        open();
        monoScoring = {
            scene,
            tick: () => {
                const state = watch.check(micSource.currentStream?.getAudioTracks()[0], performance.now());
                if (state === 'restart') {
                    debugLog('mono-frames', 'xr-restart', { restarts: watch.restarts });
                    chordRecorder?.end(); // save the take before its detector goes
                    micSource.release();
                    open();
                } else if (state === 'failed' && !reported) {
                    reported = true;
                    console.warn('[XR] Mic stopped delivering audio, scoring paused.');
                    debugLog('mono-frames', 'xr-mic-failed', { restarts: watch.restarts });
                }
                const det = micSource.current;
                if (state !== 'ok' || !det) return;
                scoring.tick(() => det.detect(), () => det.recentAudio());
                const label = micSource.currentStream?.getAudioTracks()[0]?.label ?? '';
                chordRecorder?.tick(det, label, songPlayer.currentSecond, songPlayer.isPlaying);
            },
            stop: () => { recorder?.end(notesDetected); chordRecorder?.end(); },
        };
    }

    // Disposes the mounted highway mesh and hides whichever grab bar owns it.
    // guitarGrabBarHit's own visual pill is a persistent sibling, not part of
    // highwayEntity, so disposing the mesh alone would leave it floating visible.
    function disposeHighway(): void {
        stopKeysScoring();
        stopMonoScoring();
        if (highwayEntity) {
            highwayEntity.dispose();
            highwayEntity = null;
        }
        world.globals.highwayScene = undefined;
        world.globals.songPlayer   = undefined;
        guitarGrabBarHit.visible   = false;
    }

    function showLibrary(): void {
        cancelCountdown();
        libraryPanelObj.visible = true;
        setLibraryPanelInteractive(true);
        preScenePanelObj.visible = false;
        setPreScenePanelInteractive(false);
        hideTuner();
        hideSetup();
        playPanelObj.visible     = false;
        setPlayPanelInteractive(false);
        calibrationPanelObj.visible = false;
        setCalibrationPanelInteractive(false);
        (world.globals.songPlayer as SongPlayer | undefined)?.pause();
        disposeHighway();
        micSource.release(); // song flow is over, drop the mic
        library.show(libraryPanelEntity, showPreScene);
    }
    world.globals.showLibrary = showLibrary;

    // Setup's blocked cards say which permission to explain on the flat page. null leaves with no toast.
    function exitVRFor(blocked: 'mic' | 'midi' | null): void {
        const session = world.renderer.xr.getSession();
        if (blocked) session?.addEventListener('end', blocked === 'mic' ? showMicSiteBlockedToast : showMidiSiteBlockedToast, { once: true });
        void session?.end();
    }

    // Closes whichever Setup modal is open and drops the dim. Setup's own input is restored by the caller.
    function hideSetupInfo(): void {
        infoPanelObj.visible = false;
        setInfoPanelInteractive(false);
        alertPanelObj.visible = false;
        setAlertPanelInteractive(false);
        setupScrimObj.visible = false;
    }

    // Dims Setup and shows the Fix or Skip or Bluetooth modal. Each button closes it first, then acts.
    function showSetupAlert(alert: SetupAlert): void {
        setSetupPanelInteractive(false);
        setupScrimObj.visible = true;
        alertPanelObj.visible = true;
        setAlertPanelInteractive(true);
        setupAlertScene.show(alertPanelEntity, {
            ...alert,
            buttons: alert.buttons.map(b => ({
                label: b.label,
                onClick: () => {
                    hideSetupInfo();
                    setSetupPanelInteractive(true);
                    b.onClick();
                },
            })),
        });
    }

    // Dims Setup and shows the info modal. OK returns to Setup.
    function showSetupInfo(): void {
        const info = headsetProfile(navigator.userAgent).setupInfo;
        if (!info) return;
        setSetupPanelInteractive(false);
        setupScrimObj.visible = true;
        infoPanelObj.visible = true;
        setInfoPanelInteractive(true);
        setupInfo.show(infoPanelEntity, info, () => {
            hideSetupInfo();
            setSetupPanelInteractive(true);
        });
    }

    function hideSetup(): void {
        hideSetupInfo();
        setup.hide();
        setupPanelObj.visible = false;
        setSetupPanelInteractive(false);
    }

    function showSetup(sourced: SourcedEntry, ctx: Omit<SetupContext, 'onBack' | 'onExitVR' | 'onTune' | 'onInfo' | 'onAlert'>): void {
        preScenePanelObj.visible = false;
        setPreScenePanelInteractive(false);
        setupPanelObj.visible = true;
        setSetupPanelInteractive(true);
        setup.show(setupPanelEntity, {
            ...ctx,
            onBack: () => showPreScene(sourced, true),
            onExitVR: exitVRFor,
            onTune: () => showTuner(ctx.part.tuningOffsets ?? []),
            onInfo: showSetupInfo,
            onAlert: showSetupAlert,
        });
    }

    function hideTuner(): void {
        tuner.hide();
        setupScrimObj.visible = false;
        tunerPanelObj.visible = false;
        setTunerPanelInteractive(false);
    }

    // The tuner is a modal over Setup. Setup stays up with its mic open and goes inert behind it.
    function showTuner(tuningOffsets: number[]): void {
        setSetupPanelInteractive(false);
        setupScrimObj.visible = true;
        tunerPanelObj.visible = true;
        setTunerPanelInteractive(true);
        tuner.show(tunerPanelEntity, tuningOffsets, closeTuner);
    }

    // Done returns to Setup.
    function closeTuner(): void {
        hideTuner();
        setSetupPanelInteractive(true);
    }

    function showPreScene(sourced: SourcedEntry, keepSelection = false): void {
        hideTuner();
        hideSetup();
        libraryPanelObj.visible = false;
        setLibraryPanelInteractive(false);
        calibrationPanelObj.visible = false;
        setCalibrationPanelInteractive(false);
        preScenePanelObj.visible = true;
        setPreScenePanelInteractive(true);
        preScene.show(
            preScenePanelEntity,
            sourced,
            (instrumentType: string) =>
                (world.globals.tryLoadCalibration as ((t: string) => boolean) | undefined)?.(instrumentType) ?? false,
            (sourced, partName, difficulty) => { void playEntry(sourced, partName, difficulty); },
            (sourced, partName, difficulty) => { void calibrateAndPlay(sourced, partName, difficulty); },
            repositionEntry,
            showLibrary,
            ctx => showSetup(sourced, ctx),
            keepSelection,
        );
    }

    // Builds/rebuilds the guitar/bass highway using an already-loaded SongPlayer — shared by
    // loadSong() (a fresh song, songPlayer about to load its own audio) and showActiveScene()'s
    // onDifficultyChange (same songPlayer, still playing — a difficulty change only swaps which
    // notes are charted, never the audio). Caller owns disposeHighway() beforehand and all
    // songPlayer audio state (seek/play/pause) — this only fetches chart data and builds the
    // visual highway around whatever songPlayer it's given.
    async function buildGuitarHighway(
        sourced: SourcedEntry,
        partName: string,
        selectedDifficulty: number | null,
        songPlayer: SongPlayer,
    ): Promise<{
        sections: SongSection[]; songLengthSecondsFallback: number;
        availableDifficulties: number[]; firstNoteTime: number;
    } | null> {
        const { source, entry } = sourced;
        const part = entry.parts.find(p => p.name === partName);
        if (!part) return null;

        world.globals.currentPartType = part.type;

        keysCountdownMesh.visible = false;
        world.globals.countdownMesh   = guitarCountdownMesh;
        world.globals.countdownCanvas = guitarCountdownCanvas;
        world.globals.countdownTex    = guitarCountdownTex;

        const [songStructure, instrumentNotes, songInfo] = await Promise.all([
            fetchJson<SongStructure>(source.getFileUrl(entry, 'arrangement.json')),
            fetchJson<SongInstrumentNotes>(source.getFileUrl(entry, `${partName}.json`)),
            fetchJson<SongInfo>(source.getFileUrl(entry, 'song.json')),
        ]);

        const instrumentPart =
            songInfo.InstrumentParts.find(p => p.InstrumentName === part.name) ??
            songInfo.InstrumentParts[0];

        // Swap in the AlternateLevels-resolved note set for the selected difficulty. No-op
        // (returns instrumentNotes.Notes unchanged) when selectedDifficulty is null.
        const resolvedNotes = { ...instrumentNotes, Notes: resolveNotesForDifficulty(instrumentNotes, selectedDifficulty) };

        const saved = loadSettings();
        const scene = new FretPlayerScene3D(
            world.renderer, texture, songStructure, resolvedNotes, instrumentPart,
        );
        scene.boldText           = saved.boldText;
        scene.invertStrings      = saved.invertStrings;
        scene.leftyMode          = saved.leftyMode;
        scene.noteNumbersDesktop = saved.noteNumbersDesktop;
        scene.noteNumbersXR      = saved.noteNumbersXR;
        scene.currentSecond      = songPlayer.currentSecond;

        highwayEntity = world.createTransformEntity(scene.mesh, {
            parent: guitarContentEntity,
            persistent: true,
        });
        world.globals.highwayScene = scene;
        world.globals.songPlayer   = songPlayer;

        // Not shown yet — callers reveal it once the bar's actually placed.

        const sections = instrumentNotes.Sections?.length > 0
            ? instrumentNotes.Sections
            : (songStructure.Sections ?? []);

        return {
            sections,
            songLengthSecondsFallback: songInfo.SongLengthSeconds ?? 0,
            availableDifficulties: instrumentPart.AvailableDifficulties ?? [],
            firstNoteTime: resolvedNotes.Notes[0]?.TimeOffset ?? 0,
        };
    }

    async function loadSong(
        sourced: SourcedEntry,
        partName: string,
        selectedDifficulty: number | null = null,
    ): Promise<{
        songPlayer: SongPlayer; sections: SongSection[]; totalDuration: number;
        noteMin: number; noteMax: number; availableDifficulties: number[];
    } | null> {
        disposeHighway();

        const { source, entry } = sourced;
        const part = entry.parts.find(p => p.name === partName);
        if (!part) return null;

        world.globals.currentPartType = part.type;

        const songPlayer = new SongPlayer();
        const saved = loadSettings();

        if (part.type === 'Keys') {
            guitarGrabBarHit.visible = false;
            guitarCountdownMesh.visible = false;
            world.globals.countdownMesh   = keysCountdownMesh;
            world.globals.countdownCanvas = keysCountdownCanvas;
            world.globals.countdownTex    = keysCountdownTex;

            const [songStructure, rawNotes, songInfo] = await Promise.all([
                fetchJson<SongStructure>(source.getFileUrl(entry, 'arrangement.json')),
                fetchJson<SongKeyboardNotes>(source.getFileUrl(entry, `${partName}.json`)),
                fetchJson<SongInfo>(source.getFileUrl(entry, 'song.json')),
                songPlayer.loadSong(source.getFileUrl(entry, 'song.ogg')).catch(() => {}),
            ]) as [SongStructure, SongKeyboardNotes, SongInfo, void];

            const notes   = rawNotes.Notes;
            const noteMin = notes.length > 0
                ? Math.max(21,  Math.min(...notes.map(n => n.Note)) - 1)
                : 21;
            const noteMax = notes.length > 0
                ? Math.min(108, Math.max(...notes.map(n => n.Note)) + 1)
                : 108;

            const scene = new KeysPlayerScene3D(world.renderer, texture, songStructure, rawNotes);

            scene.minKey = saved.fullKeyboard ? 21 : noteMin;
            scene.maxKey = saved.fullKeyboard ? 108 : noteMax;
            scene.syncHighwayBounds();
            scene.keyGeometry = MEASURED_KEY_GEOMETRY;
            scene.rightHandColor = fromHex(saved.keysRightHandColor);
            scene.leftHandColor  = fromHex(saved.keysLeftHandColor);

            const firstNoteTime = rawNotes.Notes[0]?.TimeOffset ?? 0;
            if (saved.skipIntro && firstNoteTime > 0) songPlayer.seekTo(firstNoteTime);
            scene.currentSecond = songPlayer.currentSecond;

            highwayEntity = world.createTransformEntity(scene.mesh, {
                parent: anchorEntity,
                persistent: true,
            });
            world.globals.highwayScene = scene;
            world.globals.songPlayer   = songPlayer;

            const totalDuration = songPlayer.duration > 0
                ? songPlayer.duration
                : (songInfo.SongLengthSeconds ?? 0);

            // MIDI-imported Keys songs never carry AvailableDifficulties — no generation logic
            // for dynamic difficulty tiers exists on that import path.
            return { songPlayer, sections: rawNotes.Sections ?? [], totalDuration, noteMin, noteMax, availableDifficulties: [] };
        }

        // ── Guitar / Bass ────────────────────────────────────────────────────────
        // Audio load and chart fetch/build run in parallel (same as before the split) — only
        // songPlayer.duration (needed for totalDuration below) has to wait for audio to resolve.
        const audioLoad = songPlayer.loadSong(source.getFileUrl(entry, 'song.ogg')).catch(() => {});
        const result = await buildGuitarHighway(sourced, partName, selectedDifficulty, songPlayer);
        await audioLoad;
        if (!result) return null;

        if (saved.skipIntro && result.firstNoteTime > 0) songPlayer.seekTo(result.firstNoteTime);

        const totalDuration = songPlayer.duration > 0
            ? songPlayer.duration
            : result.songLengthSecondsFallback;

        return {
            songPlayer, sections: result.sections, totalDuration, noteMin: 21, noteMax: 108,
            availableDifficulties: result.availableDifficulties,
        };
    }

    async function playEntry(entry: SourcedEntry, partName: string, difficulty: number | null): Promise<void> {
        const result = await loadSong(entry, partName, difficulty);
        if (!result) { showLibrary(); return; }
        const { songPlayer, sections, totalDuration, noteMin, noteMax, availableDifficulties } = result;
        // Saved position was already loaded by the Song page, reveal it now that we're playing.
        if (world.globals.currentPartType !== 'Keys') guitarGrabBarHit.visible = true;
        showActiveScene(entry, songPlayer, sections, totalDuration, noteMin, noteMax, availableDifficulties, difficulty, partName);
    }

    async function repositionEntry(entry: SourcedEntry, partName: string, difficulty: number | null): Promise<void> {
        const result = await loadSong(entry, partName, difficulty);
        if (!result) { showLibrary(); return; }
        const { songPlayer, sections, totalDuration, noteMin, noteMax, availableDifficulties } = result;

        // Reached from PreScene — preScenePanelObj is still visible at this
        // point (showPreScene() set it). CalibrationSystem's panel occupies
        // the exact same grabBarEntity-relative slot as every other panel, so
        // leaving PreScene's panel visible alongside it causes z-fighting.
        preScenePanelObj.visible = false;
        setPreScenePanelInteractive(false);
        hideSetup();
        (world.globals.showCalibrationFineTune as ((d: () => void) => void) | undefined)?.(
            () => showActiveScene(entry, songPlayer, sections, totalDuration, noteMin, noteMax, availableDifficulties, difficulty, partName),
        );
    }

    async function calibrateAndPlay(entry: SourcedEntry, partName: string, difficulty: number | null): Promise<void> {
        const result = await loadSong(entry, partName, difficulty);
        if (!result) { showLibrary(); return; }
        const { songPlayer, sections, totalDuration, noteMin, noteMax, availableDifficulties } = result;

        // Same reasoning as repositionEntry() above — also reached from
        // PreScene, first-time calibration.
        preScenePanelObj.visible = false;
        setPreScenePanelInteractive(false);
        hideSetup();
        (world.globals.startCalibration as ((d: () => void) => void) | undefined)?.(
            () => showActiveScene(entry, songPlayer, sections, totalDuration, noteMin, noteMax, availableDifficulties, difficulty, partName),
        );
    }

    // Setup releases MIDI when it hides, so reopen it for held keys. refresh() never prompts.
    function showHeldKeys(songPlayer: SongPlayer): void {
        const scene = world.globals.highwayScene;
        if (!(scene instanceof KeysPlayerScene3D)) return;
        const saved = loadSavedInput('Keys');
        const input = saved === 'mic' ? 'none' : saved; // Keys mic is off in XR, see XRSetupScene
        const midi = input === 'midi';
        scene.pressedKeys = midi ? midiSource.held : new Set();
        if (midi) void midiSource.refresh();
        if (!midi) { stopKeysScoring(); return; }
        if (keysScoring?.scene === scene && keysScoring.input === input) return; // same scene after Settings or calibration
        stopKeysScoring();
        const { notes, notesDetected } = scene.detectionState();
        const targets = notes.map(n => ({ time: n.TimeOffset, midi: n.Note }));
        if (midi) {
            const scoring = new MidiScoring({ targets, notesDetected, time: songPlayer });
            const stopNotes = midiSource.onNote(e => scoring.noteOn(e.note));
            keysScoring = {
                scene, player: songPlayer, input, live: true, last: songPlayer.currentSecond,
                sweep: () => scoring.sweep(), reset: () => scoring.reset(), stop: stopNotes,
            };
            return;
        }
        const config = polyphonConfigFromParams(new URLSearchParams(location.search));
        const pipeline = new NoteFramePipeline({
            targets, notesDetected, time: songPlayer, latency: () => POLYPHON_LATENCY, config,
            scorer: { tolerance: 0, octaveFold: false }, devOffset: polyphonOffsetFromParams(new URLSearchParams(location.search)),
        });
        const heard = new HeardKeys(targets);
        scene.pressedKeys = heard.keys;
        let frames = 0, withNotes = 0, restarts = 0;
        // A dead mic track stops the detector. Drop the shared stream and reopen it, a few tries at most.
        const restart = (): void => {
            if (keysScoring !== entry || restarts >= 3) return;
            restarts++;
            entry.live = false;
            adapter.stop();
            micSource.release();
            window.setTimeout(() => {
                if (keysScoring !== entry) return;
                void adapter.start().then(ok => { if (keysScoring === entry) entry.live = ok; debugLog('polyphon', 'xr-restart', { ok, restarts }); });
            }, 300);
        };
        const adapter = new PolyphonAdapter({
            config,
            onFrame: f => {
                frames++; if (f.length) withNotes++;
                const { on } = heard.update(f, songPlayer.currentSecond);
                for (const midi of on) debugLog('polyphon', 'key-on', { midi, sec: songPlayer.currentSecond });
                pipeline.feed(f);
            },
            onError: err => { debugLog('polyphon', 'error', { message: String(err) }); if (String(err).includes('track ended')) restart(); },
        });
        const statTimer = window.setInterval(() => debugLog('polyphon', 'xr-frames', {
            frames, withNotes, observed: pipeline.observed, stats: adapter.stats,
            trackState: micSource.currentStream?.getAudioTracks()[0]?.readyState, muted: micSource.currentStream?.getAudioTracks()[0]?.muted,
        }), 2000);
        const entry = {
            scene, player: songPlayer, input, live: false, last: songPlayer.currentSecond,
            sweep: () => pipeline.sweep(), reset: () => pipeline.reset(),
            stop: () => { adapter.stop(); heard.clear(); window.clearInterval(statTimer); },
        };
        keysScoring = entry;
        void adapter.start().then(ok => {
            debugLog('polyphon', 'xr-start', { ok, notes: targets.length, pitches: [...new Set(targets.map(t => t.midi))].sort((a, b) => a - b).join(','), assets: config.assetBaseUrl, hasStream: !!micSource.currentStream });
            if (keysScoring !== entry) adapter.stop(); // scene gone while starting
            else entry.live = ok;
        });
    }

    function showActiveScene(
        entry: SourcedEntry,
        songPlayer: SongPlayer,
        sections: SongSection[],
        totalDuration: number,
        noteMin: number,
        noteMax: number,
        availableDifficulties: number[],
        // Raw Difficulty value from Song, or (on same-session re-entry from showSettings/
        // resumeWithCountdown below) the live value read back from activeScene itself — never a
        // hard reset, see XRActiveScene.show()'s own comment on why that mattered.
        initialDifficulty: number | null,
        // Needed to rebuild via loadSong() again on a mid-play Difficulty change (onDifficultyChange
        // below) — not read here otherwise, showActiveScene itself doesn't need to know which part.
        partName: string,
    ): void {
        // Cancels any stale countdown from a previous call (e.g. returning
        // from Settings/Calibration while one was still pending) — the
        // `if (!songPlayer.isPlaying)` check below may start a fresh, valid
        // one right after, which is fine since that happens after this.
        cancelCountdown();
        libraryPanelObj.visible  = false;
        setLibraryPanelInteractive(false);
        settingsPanelObj.visible = false;
        setSettingsPanelInteractive(false);
        preScenePanelObj.visible = false;
        setPreScenePanelInteractive(false);
        hideTuner();
        hideSetup();
        showHeldKeys(songPlayer);
        startMonoScoring(songPlayer, entry, partName);
        calibrationPanelObj.visible = false;
        setCalibrationPanelInteractive(false);
        playPanelObj.visible     = true;
        setPlayPanelInteractive(true);
        world.globals.updateActivePanel = undefined;

        // Changing Difficulty calls buildGuitarHighway() directly (not loadSong()) with the same
        // still-playing songPlayer — audio is never touched (no pause/seek/reload), only the
        // chart/highway geometry swaps under it. totalDuration/noteMin/noteMax are reused
        // unchanged from this closure since the audio didn't change; sections/availableDifficulties
        // come back fresh from the rebuild as a natural byproduct of re-fetching song.json anyway.
        const onDifficultyChange = async (newDifficulty: number): Promise<void> => {
            disposeHighway();
            const result = await buildGuitarHighway(entry, partName, newDifficulty, songPlayer);
            if (!result) { showLibrary(); return; }
            // Already placed — disposeHighway() just hid it.
            guitarGrabBarHit.visible = true;
            showActiveScene(
                entry, songPlayer, result.sections, totalDuration, noteMin, noteMax,
                result.availableDifficulties, newDifficulty, partName,
            );
        };

        activeScene.show(
            playPanelEntity,
            entry.entry.songName,
            entry.entry.artistName,
            entry.source.getAlbumArtUrl(entry.entry),
            songPlayer,
            totalDuration,
            sections,
            availableDifficulties,
            initialDifficulty,
            onDifficultyChange,
            (done: () => void) => {
                // Do NOT hide playPanelObj here. Guitar's recalibrate is
                // instant/no-panel (see CalibrationSystem.ts) — `done` here is
                // just XRActiveScene's own rerender(), not a full
                // showActiveScene() re-run, so hiding this panel would leave
                // it permanently invisible (nothing else would ever set it
                // visible again for that path). Keys DOES show its own panel
                // over this same slot — CalibrationSystem._showPanel() is
                // responsible for hiding this one first when that happens,
                // since only it knows whether a panel is actually about to
                // show.
                (world.globals.recalibrate as ((d: () => void) => void) | undefined)?.(done);
            },
            (pausedAt: number) => resumeWithCountdown(
                pausedAt, entry, songPlayer, sections, totalDuration, noteMin, noteMax, availableDifficulties,
                activeScene.selectedDifficulty, partName,
            ),
            () => showSettings(
                entry, songPlayer, sections, totalDuration, noteMin, noteMax, availableDifficulties,
                activeScene.selectedDifficulty, partName,
            ),
            (cb: () => void) => { world.globals.updateActivePanel = cb; },
            () => {
                songPlayer.pause();
                world.globals.updateActivePanel = undefined;
                showLibrary();
            },
        );

        if (!songPlayer.isPlaying) {
            resumeWithCountdown(
                songPlayer.currentSecond, entry, songPlayer, sections, totalDuration, noteMin, noteMax,
                availableDifficulties, activeScene.selectedDifficulty, partName,
            );
        }
    }

    function showSettings(
        entry: SourcedEntry,
        songPlayer: SongPlayer,
        sections: SongSection[],
        totalDuration: number,
        noteMin: number,
        noteMax: number,
        availableDifficulties: number[],
        initialDifficulty: number | null,
        partName: string,
    ): void {
        // Same reasoning as showLibrary()/showActiveScene() — Settings is
        // reachable from Play HUD's Settings button while a countdown may be
        // pending, and its own completion routes back through
        // showActiveScene(), not through resumeWithCountdown() again.
        cancelCountdown();
        libraryPanelObj.visible  = false;
        setLibraryPanelInteractive(false);
        settingsPanelObj.visible = true;
        setSettingsPanelInteractive(true);
        playPanelObj.visible     = false;
        setPlayPanelInteractive(false);
        hideTuner();
        hideSetup();
        calibrationPanelObj.visible = false;
        setCalibrationPanelInteractive(false);
        world.globals.updateActivePanel = undefined;
        settingsScene.show(
            settingsPanelEntity,
            noteMin,
            noteMax,
            world.globals.highwayScene instanceof FretPlayerScene3D,
            (s: Settings) => {
                const scene = world.globals.highwayScene;
                if (scene instanceof KeysPlayerScene3D) {
                    scene.minKey = s.fullKeyboard ? 21 : noteMin;
                    scene.maxKey = s.fullKeyboard ? 108 : noteMax;
                    scene.syncHighwayBounds();
                    scene.rightHandColor = fromHex(s.keysRightHandColor);
                    scene.leftHandColor  = fromHex(s.keysLeftHandColor);
                } else if (scene instanceof FretPlayerScene3D) {
                    scene.boldText           = s.boldText;
                    scene.invertStrings      = s.invertStrings;
                    scene.leftyMode          = s.leftyMode;
                    scene.noteNumbersDesktop = s.noteNumbersDesktop;
                    scene.noteNumbersXR      = s.noteNumbersXR;
                    (world.globals.setGuitarHighwayScale as ((m: number) => void) | undefined)?.(s.guitarHighwayScale);
                }
                showActiveScene(entry, songPlayer, sections, totalDuration, noteMin, noteMax, availableDifficulties, initialDifficulty, partName);
            },
        );
    }

    function resumeWithCountdown(
        pausedAt: number,
        entry: SourcedEntry,
        songPlayer: SongPlayer,
        sections: SongSection[],
        totalDuration: number,
        noteMin: number,
        noteMax: number,
        availableDifficulties: number[],
        initialDifficulty: number | null,
        partName: string,
    ): void {
        const resumeAt = Math.max(0, pausedAt - 3);

        songPlayer.pause();
        songPlayer.seekTo(resumeAt);
        // Replayed notes before the pause point aren't scored again, same as desktop.
        const scene = world.globals.highwayScene;
        if (scene instanceof FretPlayerScene3D) scene.gracePeriodEndTime = pausedAt;

        world.globals.rollbackState = { from: pausedAt, to: resumeAt, startMs: performance.now() };

        countdown.start(
            n => { world.globals.countdownN = n; },
            () => {
                world.globals.countdownN = undefined;
                songPlayer.play();
                showActiveScene(entry, songPlayer, sections, totalDuration, noteMin, noteMax, availableDifficulties, initialDifficulty, partName);
            },
        );
    }

    // ── Screens ───────────────────────────────────────────────────────────────

    const library       = new XRSongLibrary(sourcedEntries);
    const preScene      = new XRPreScene();
    const setup         = new XRSetupScene();
    const tuner         = new XRTunerScene();
    const setupInfo     = new XRSetupInfoScene();
    const setupAlertScene = new XRSetupAlertScene();
    const activeScene   = new XRActiveScene();
    const settingsScene = new XRSettingsScene();

    // ── Systems ───────────────────────────────────────────────────────────────

    world.globals.tunerTick = () => { tuner.tick(performance.now()); setup.tick(); };
    world.registerSystem(CalibrationSystem);
    world.registerSystem(HighwaySystem);

    // ── Initial state ─────────────────────────────────────────────────────────

    showLibrary();

    // ── Keyboard shortcuts (desktop / device mode) ────────────────────────────

    document.addEventListener("keydown", (e) => {
        if (e.code === "Space" && !e.repeat) {
            e.preventDefault();
            const sp = world.globals.songPlayer as SongPlayer | undefined;
            if (sp) { if (sp.isPlaying) sp.pause(); else sp.play(); }
        }
        if (e.code === "KeyV" && !e.repeat) {
            world.launchXR();
        }
    });

}).catch((err: unknown) => {
    console.error('[v2 XR] World.create or bootstrap failed:', err);
});
