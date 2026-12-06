import type { Entity, UIKitDocument } from "@iwsdk/core";
import { PanelDocument } from "@iwsdk/core";
import { TunerMachine, midiToNoteName, centsLabel } from "../shared/TunerMachine";
import { micSource } from "../shared/MicSource";
import { stringColorCss } from "../shared/StringColors";
import { loadSettings } from "../shared/Settings";
import { debugLog } from "../shared/DebugLog";

// ── XRTunerScene ──────────────────────────────────────────────────────────────
// The guitar tuner modal over Setup (ui/tuner.uikitml). Setup owns the mic, permission and
// device cards, so this only borrows the open detector and drives the shared TunerMachine.

// Box 2 column slots present in the markup (7-string guitar).
const MAX_STRINGS = 7;
const IDLE_COLOR = '#555555';
// Box 1 width in panel cm (37 minus .boxes side padding) and its corner radius as a percent
// of that. The wipe strips stop short of the corners so they stay inside the curve.
const BOX1_WIDTH = 33;
const BOX1_CORNER_PCT = (0.8 / BOX1_WIDTH) * 100;

export class XRTunerScene {
    private _doc: UIKitDocument | null = null;
    private _machine: TunerMachine | null = null;
    private _active = false;
    private _onDone: () => void = () => {};
    // Last values written by tick, so unchanged frames skip setProperties.
    private _lastLive = new Map<string, string>();
    private _lastStringSig = '';

    // Opens over Setup, which keeps the mic open. Done and the auto-advance both call onDone.
    show(panelEntity: Entity, tuningOffsets: number[], onDone: () => void): void {
        this._onDone = onDone;
        this._machine = new TunerMachine(tuningOffsets, loadSettings().inputGain ?? 1, g => micSource.current?.setGain(g));
        this._lastLive.clear();
        this._lastStringSig = '';
        this._active = true;

        const proceed = (doc: UIKitDocument) => {
            this._doc = doc;
            this._render(doc);
            this._updateOverlays(doc, this._machine!);
        };
        if (this._doc) { proceed(this._doc); return; }

        const poll = () => {
            const doc = panelEntity.getValue(PanelDocument, 'document') as UIKitDocument | null;
            if (doc) { proceed(doc); return; }
            setTimeout(poll, 100);
        };
        poll();
    }

    private _render(doc: UIKitDocument): void {
        const m = this._machine;
        if (!m) return;
        this._setClick(doc, 'tn-done', () => this._onDone());
        this._setClick(doc, 'tn-restart', () => { m.restart(); this._lastStringSig = ''; });
        this._renderStrings(doc, m);
    }

    private _renderStrings(doc: UIKitDocument, m: TunerMachine): void {
        const current = m.currentString;
        const color = current >= 0 ? stringColorCss(current) ?? '#ffffff' : IDLE_COLOR;
        doc.getElementById('tn-b1-border')?.setProperties({ borderColor: color });
        doc.getElementById('tn-b1-label')?.setProperties({
            text: current >= 0 ? midiToNoteName(m.targetMidis[current]) : '',
            color,
        });

        const n = Math.min(m.offsets.length, MAX_STRINGS);
        for (let i = 0; i < MAX_STRINGS; i++) {
            const col = doc.getElementById(`tn-col-${i}`);
            if (!col) continue;
            col.setProperties({ display: i < n ? 'flex' : 'none' });
            if (i >= n) continue;

            const state = m.checkState(i);
            // Bold/bright for the current string, dimmed for the rest.
            col.setProperties({ opacity: i === current ? 1 : 0.5 });
            const stringColor = stringColorCss(i) ?? '#ffffff';
            doc.getElementById(`tn-name-${i}`)?.setProperties({
                text: midiToNoteName(m.targetMidis[i]),
                color: stringColor,
            });
            // uikit can't tint images, so each string color has its own pre-faded PNG (tools/gen-tuner-fade.ts).
            // keepAspectRatio off so the texture doesn't resize the line once it loads.
            doc.getElementById(`tn-line-${i}`)?.setProperties({
                src: `${import.meta.env.BASE_URL}tuner-fade-${stringColor.slice(1)}.png`,
                keepAspectRatio: false,
            });
            // Pending checks stay dim, done checks are white.
            doc.getElementById(`tn-check-${i}`)?.setProperties({
                opacity: state === 'done' ? 1 : state === 'pending' ? 0.25 : 0,
            });
        }
    }

    hide(): void {
        this._active = false;
    }

    // Runs every frame while the modal is shown. timestamp is performance.now() in ms.
    tick(timestamp: number): void {
        const doc = this._doc;
        const m = this._machine;
        if (!this._active || !doc || !m) return;

        const det = micSource.current;
        const result = det?.detect() ?? null;
        const rms = det?.lastRms ?? 0;
        m.update(timestamp, result, rms);
        debugLog('tuner-frames', 'f', {
            s: m.currentString, ph: m.phase.tag, rms: +rms.toFixed(5),
            hz: result ? +result.frequency.toFixed(2) : null, cl: result ? +result.clarity.toFixed(3) : null,
            c: m.displayCents === null ? null : +m.displayCents.toFixed(1),
        });
        if (m.takeCompleteHold(timestamp) && (loadSettings().tunerAutoAdvance ?? true)) {
            this._onDone();
            return;
        }

        const sig = `${m.phase.tag}|${m.currentString}|${m.offsets.map((_, i) => m.checkState(i) ?? '-').join()}`;
        if (sig !== this._lastStringSig) {
            this._lastStringSig = sig;
            this._renderStrings(doc, m);
        }
        this._updateNeedle(doc, m);
        this._updateOverlays(doc, m);
    }

    // Writes properties only when they changed since the last frame.
    private _setLive(doc: UIKitDocument, id: string, props: Record<string, unknown>): void {
        const key = JSON.stringify(props);
        if (this._lastLive.get(id) === key) return;
        this._lastLive.set(id, key);
        doc.getElementById(id)?.setProperties(props);
    }

    private _updateNeedle(doc: UIKitDocument, m: TunerMachine): void {
        const show = m.showNeedle;
        const pct = show ? Math.round((Math.max(-50, Math.min(50, m.displayCents!)) + 50) * 10) / 10 : 50;
        const p = show ? Math.round(m.dwellProgress * 50) / 50 : 0;

        this._setLive(doc, 'tn-bar', { display: show ? 'flex' : 'none', positionLeft: `${pct}%` });
        this._setLive(doc, 'tn-cents', {
            display: show ? 'flex' : 'none',
            positionLeft: `${pct}%`,
            transformTranslateX: `-${pct}%`,
            ...(show ? { text: centsLabel(m.displayCents!) } : {}),
        });

        // White strips spread both ways from the bar's center target along the top and bottom
        // edges, then the full white border takes over at 100%.
        const lo = Math.max(50 * (1 - p), BOX1_CORNER_PCT);
        const hi = Math.min(50 + 50 * p, 100 - BOX1_CORNER_PCT);
        const strip = {
            display: p > 0 && p < 1 ? 'flex' : 'none',
            positionLeft: `${lo}%`,
            width: `${Math.max(0, hi - lo)}%`,
        };
        this._setLive(doc, 'tn-strip-top', strip);
        this._setLive(doc, 'tn-strip-bottom', strip);
        this._setLive(doc, 'tn-lock', { display: p >= 1 ? 'flex' : 'none' });
    }

    // The In tune overlay hides both boxes so their images can't z-fight through it.
    private _updateOverlays(doc: UIKitDocument, m: TunerMachine): void {
        const done = m.phase.tag === 'complete';
        this._setLive(doc, 'tn-done-overlay', { display: done ? 'flex' : 'none' });
        this._setLive(doc, 'tn-box1', { display: done ? 'none' : 'flex' });
        this._setLive(doc, 'tn-box2', { display: done ? 'none' : 'flex' });
    }

    private _setClick(doc: UIKitDocument, id: string, onClick: () => void): void {
        doc.getElementById(id)?.setProperties({ onClick });
    }
}
