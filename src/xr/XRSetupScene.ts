import type { Entity, UIKitDocument } from "@iwsdk/core";
import { PanelDocument } from "@iwsdk/core";
import type { SongIndexPart } from "../shared/SongIndex";
import { allowedInputs, setupCardState, setupPlay, type InputChoice, type SetupCardState, type SetupInputs } from "../shared/SetupModel";
import { tunerMinHz } from "../shared/TunerMachine";
import { cardCopy, notReadyCopy, XR_MIC_APP_BLOCKED, type CardCopy } from "../shared/SetupCopy";
import { loadSavedInput, loadSettings, saveSavedInput, saveSettings } from "../shared/Settings";
import { headsetProfile } from "../shared/HeadsetProfile";
import { micSource } from "../shared/MicSource";
import { midiSource, type MidiStatus } from "../shared/MidiSource";
import {
    INPUT_POLL_MS, inputSignature, isBuiltInRoute, micOpenTimeoutMs, reconcileInputs, requestFailureState, requestHangState,
    type InputDevice,
} from "../shared/MicPolicy";
import { pollPermission, permissionState } from "../shared/PermissionState";
import { OptionDropdown, type DynamicOption, type OptionMenuLayout, type WorldPointerEvent } from "./OptionDropdown";

// uikit Setup panel (ui/setup.uikitml): Input choice and its card for None, Mic and MIDI.

const INPUT_LABEL: Record<InputChoice, string> = { none: 'None', mic: 'Mic', midi: 'MIDI' };
const XR_OFFERED: readonly InputChoice[] = ['none', 'mic', 'midi'];

// Mirrors .option-item/.option-menu-inner in ui/setup.uikitml. Menu height is set per option count.
const ITEM_HEIGHT = 2.2;
const ITEM_GAP = 0.3;
const MENU_PADDING = 0.8;
const MAX_MENU_ITEMS = 6;
const CARD_LINE_SLOTS = 3;

// Same range and step as the desktop gain slider.
const MIN_GAIN = 1;
const MAX_GAIN = 24;
const GAIN_STEP = 0.5;
// Lower than the detector default because the Quest mic is quiet.
const XR_MIN_RMS = 0.001;
// Same mapping as the desktop meter: full at rms 1/6, green once clearly audible.
const METER_SCALE = 6;
const METER_LIVE_RMS = 0.05;
// A request pending this long means the OS Browser toggle is off.
const REQUEST_HANG_MS = 500;

// Once per page session, like the tuner's pages.
let reminderShown = false;
let requirementsShown = false;

type Modal = 'notReady' | 'steps' | 'bluetooth';

export interface SetupContext {
    part: SongIndexPart;
    hasSavedCal: boolean;
    onBack: () => void;
    /** Starts the song. Called for Play and for Skip in the Fix or Skip modal. */
    onPlay: () => void;
    onReposition: () => void;
    /** Ends the XR session. A blocked kind asks the flat page to show that permission's unblock steps afterwards. */
    onExitVR: (blocked: 'mic' | 'midi' | null) => void;
    /** Opens the tuner for a stringed part. */
    onTune: () => void;
}

export class XRSetupScene {
    // Resolved once (the panel entity/document persist), then reused across every show().
    private _doc: UIKitDocument | null = null;
    private _ctx: SetupContext | null = null;
    private _input: InputChoice = 'none';
    private _profile = headsetProfile(navigator.userAgent);
    private _active = false;
    // Bumped on every input start and hide, so async mic work from an older start is dropped.
    private _gen = 0;

    // Mic state. null permission means the first read is still pending.
    private _permission: PermissionState | null = null;
    private _appBlocked = false;
    private _opening = false;
    private _requestPending = false;
    private _stopPoll: (() => void) | null = null;
    private _stopInputWatch: (() => void) | null = null;
    private _micTimer: ReturnType<typeof setTimeout> | null = null;
    private _micOpened = false;
    private _devices: InputDevice[] = [];
    private _devicesListed = false;
    private _deviceId: string | undefined;
    private _userPicked = false;
    private _inputSig = '';
    private _gain = 1;
    private _showRequirements = false;
    private _lastLive = new Map<string, string>();

    // MIDI state. Permission shares _permission with the mic.
    private _midi: MidiStatus = midiSource.current;
    private _stopMidi: (() => void) | null = null;

    private _inputDropdown = new OptionDropdown({
        trigger: 'su-input-trigger',
        triggerLabelSlot: 'su-input-trigger-label-slot',
        chevronDown: 'su-input-chevron-down',
        chevronUp: 'su-input-chevron-up',
        menu: 'su-input-menu',
        menuInner: 'su-input-menu-inner',
    });
    private _micDropdown = new OptionDropdown({
        trigger: 'su-mic-trigger',
        triggerLabelSlot: 'su-mic-trigger-label-slot',
        chevronDown: 'su-mic-chevron-down',
        chevronUp: 'su-mic-chevron-up',
        menu: 'su-mic-menu',
        menuInner: 'su-mic-menu-inner',
    });

    show(panelEntity: Entity, ctx: SetupContext): void {
        this._ctx = ctx;
        this._active = true;
        const saved = loadSavedInput(ctx.part.type);
        this._input = XR_OFFERED.includes(saved) && allowedInputs(ctx.part.type).includes(saved) ? saved : 'none';
        this._gain = Math.min(loadSettings().inputGain ?? 1, MAX_GAIN);
        this._lastLive.clear();
        this._startInput();

        const proceed = (doc: UIKitDocument) => {
            this._doc = doc;
            this._closeModal(doc);
            this._render(doc, ctx);
        };
        if (this._doc) { proceed(this._doc); return; }

        const poll = () => {
            const doc = panelEntity.getValue(PanelDocument, 'document') as UIKitDocument | null;
            if (doc) { proceed(doc); return; }
            setTimeout(poll, 100);
        };
        poll();
    }

    // Releases the mic and stops the polls. Called whenever the panel is hidden.
    hide(): void {
        this._active = false;
        this._stopInput();
    }

    // The tuner modal sits over this panel. The scrim hides the card so nothing shows through it.
    setCovered(covered: boolean): void {
        const doc = this._doc;
        if (!doc) return;
        for (const id of ['su-modal-notready', 'su-modal-steps', 'su-modal-bt']) this._setDisplay(doc, id, false);
        this._setDisplay(doc, 'su-scrim', covered);
    }

    // Runs every frame while the panel is shown. Paints the meter and keeps the card in step.
    tick(): void {
        const doc = this._doc;
        if (!this._active || !doc) return;
        const rms = micSource.current?.lastRms ?? 0;
        const pct = Math.round(Math.min(rms * METER_SCALE, 1) * 50) * 2;
        this._setLive(doc, 'su-meter-fill', {
            height: `${pct}%`,
            backgroundColor: rms > METER_LIVE_RMS ? '#44cc44' : '#cc8800',
        });
    }

    // ── Input and mic lifecycle ────────────────────────────────────────────

    private _stopInput(): void {
        this._gen++;
        this._stopPoll?.();
        this._stopPoll = null;
        this._stopInputWatch?.();
        this._stopMidi?.();
        this._stopMidi = null;
        this._clearMicTimer();
        micSource.release();
        midiSource.release();
        micSource.setDetection({});
        this._permission = null;
        this._appBlocked = false;
        this._opening = false;
        this._micOpened = false;
        this._devices = [];
        this._devicesListed = false;
        this._deviceId = undefined;
        this._userPicked = false;
    }

    private _startInput(): void {
        this._stopInput();
        if (this._input === 'midi') { this._startMidi(); return; }
        if (this._input !== 'mic') return;
        this._showRequirements = !!this._profile.requirements && !requirementsShown;
        requirementsShown = true;
        const gen = this._gen;
        this._stopPoll = pollPermission('microphone', state => this._onPermission(gen, state ?? 'prompt'));
    }

    private _startMidi(): void {
        const gen = this._gen;
        this._midi = midiSource.current;
        this._stopMidi = midiSource.subscribe(s => { if (gen === this._gen) { this._midi = s; this._refresh(); } });
        this._stopPoll = pollPermission('midi', state => this._onMidiPermission(gen, state ?? 'prompt'));
    }

    private _onMidiPermission(gen: number, state: PermissionState): void {
        if (gen !== this._gen) return;
        this._permission = state;
        // MidiSource doesn't watch permission, so a revoke must drop access before the re-read.
        if (state === 'denied') midiSource.release();
        if (state !== 'prompt') void midiSource.refresh();
        this._refresh();
    }

    private _onPermission(gen: number, state: PermissionState): void {
        if (gen !== this._gen) return;
        this._permission = state;
        if (state === 'granted') {
            if (!micSource.current && !this._opening) void this._openMic(gen);
        } else {
            // A revoke or a prompt never keeps the stream, so the meter can't run behind a permission card.
            this._clearMicTimer();
            micSource.release();
            this._opening = false;
            this._appBlocked = false;
        }
        this._refresh();
    }

    // Lists inputs first so an external mic is chosen before opening, with no Default-then-USB flash.
    private async _openMic(gen: number): Promise<void> {
        this._opening = true;
        if (!this._devicesListed) await this._listDevices(gen);
        if (gen !== this._gen) return;
        const t0 = performance.now();
        this._clearMicTimer();
        this._micTimer = setTimeout(async () => {
            if (gen !== this._gen) return;
            // Site allowed yet still pending means the OS Browser toggle is off.
            if (await permissionState('microphone') === 'granted' && gen === this._gen && this._opening) {
                this._appBlocked = true;
                this._refresh();
            }
        }, micOpenTimeoutMs(this._micOpened));
        // A stringed part also sets the tuner's pitch floor, since the tuner modal borrows this stream.
        const offsets = this._ctx?.part.tuningOffsets;
        micSource.setDetection({ minRms: XR_MIN_RMS, minHz: offsets ? tunerMinHz(offsets) : undefined });
        micSource.setGain(this._gain);
        const det = await micSource.setDevice(this._deviceId);
        if (gen !== this._gen) return;
        this._clearMicTimer();
        this._opening = false;
        if (!det) {
            const state = await permissionState('microphone');
            if (gen !== this._gen) return;
            this._appBlocked = state !== 'denied';
            this._refresh();
            return;
        }
        this._appBlocked = false;
        this._micOpened = true;
        console.log('[setup] mic ready', Math.round(performance.now() - t0), 'ms');
        this._watchDevices(gen);
        this._refresh();
    }

    private async _listDevices(gen: number): Promise<void> {
        try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            if (gen !== this._gen) return;
            this._devicesListed = true;
            this._inputSig = inputSignature(devices);
            const r = reconcileInputs(devices, { id: this._deviceId, userPicked: this._userPicked }, this._profile);
            this._devices = r.inputs;
            this._deviceId = r.activeId;
            this._userPicked = r.userPicked;
            // A changed device is a reopen. A plain refresh only redraws.
            if (r.action !== 'refresh' && micSource.current) void this._reopenMic(gen);
            else this._refresh();
        } catch {
            this._devicesListed = true;
        }
    }

    private async _reopenMic(gen: number): Promise<void> {
        this._opening = true;
        const det = await micSource.setDevice(this._deviceId);
        if (gen !== this._gen) return;
        this._opening = false;
        if (!det) this._appBlocked = (await permissionState('microphone')) !== 'denied';
        if (gen !== this._gen) return;
        this._refresh();
    }

    // Follows a USB mic plugged in or pulled while the card is up.
    private _watchDevices(gen: number): void {
        if (this._stopInputWatch) return;
        const check = async (): Promise<void> => {
            if (gen !== this._gen) return;
            try {
                const devices = await navigator.mediaDevices.enumerateDevices();
                if (inputSignature(devices) !== this._inputSig) await this._listDevices(gen);
            } catch { /* keep the current list */ }
        };
        const onChange = (): void => { void check(); };
        navigator.mediaDevices.addEventListener('devicechange', onChange);
        const timer = setInterval(onChange, INPUT_POLL_MS);
        this._stopInputWatch = () => {
            navigator.mediaDevices.removeEventListener('devicechange', onChange);
            clearInterval(timer);
            this._stopInputWatch = null;
        };
    }

    // Called from the Exit VR press so the browser raises its prompt, which ends the session.
    private _requestMic(): void {
        if (this._requestPending) return;
        this._requestPending = true;
        const hang = setTimeout(async () => {
            const next = requestHangState(await permissionState('microphone'));
            if (next === 'appBlocked') { this._appBlocked = true; this._refresh(); }
        }, REQUEST_HANG_MS);
        navigator.mediaDevices.getUserMedia({ audio: true })
            .finally(() => { clearTimeout(hang); this._requestPending = false; })
            .then(stream => { stream.getTracks().forEach(t => t.stop()); })
            .catch(async () => {
                if (requestFailureState(await permissionState('microphone')) === 'appBlocked') { this._appBlocked = true; this._refresh(); }
            });
    }

    private _clearMicTimer(): void {
        if (this._micTimer) clearTimeout(this._micTimer);
        this._micTimer = null;
    }

    private _selectDevice(id: string | undefined): void {
        if (id === this._deviceId) return;
        this._deviceId = id;
        this._userPicked = id !== undefined;
        void this._reopenMic(this._gen);
    }

    // ── Rendering ───────────────────────────────────────────────────────────

    private _inputs(): SetupInputs {
        return {
            input: this._input, permission: this._permission, midiSupported: 'requestMIDIAccess' in navigator,
            micStreamOpen: !!micSource.current, midiPortCount: this._midi.ports.length, firstNoteSeen: this._midi.state === 'first-note',
        };
    }

    private _cardState(): SetupCardState {
        return setupCardState(this._inputs());
    }

    private _refresh(): void {
        if (this._doc && this._ctx) this._render(this._doc, this._ctx);
    }

    private _render(doc: UIKitDocument, ctx: SetupContext): void {
        this._setClick(doc, 'su-back', ctx.onBack);
        this._setDisplay(doc, 'su-recal', ctx.hasSavedCal);
        this._setClick(doc, 'su-recal', ctx.onReposition);
        this._setClick(doc, 'su-play', () => this._play(doc, ctx));
        this._wireInputDropdown(doc, ctx.part.type);
        this._renderCard(doc, ctx);
    }

    private _wireInputDropdown(doc: UIKitDocument, type: string): void {
        const choices = allowedInputs(type).filter(c => XR_OFFERED.includes(c));
        this._inputDropdown.setTriggerLabel(doc, INPUT_LABEL[this._input], 'option-label');

        const options: DynamicOption[] = choices.map(c => ({
            label: INPUT_LABEL[c],
            selected: c === this._input,
            onSelect: () => this._selectInput(type, c),
        }));
        const menuHeight = options.length * ITEM_HEIGHT + (options.length - 1) * ITEM_GAP + MENU_PADDING;
        doc.getElementById('su-input-menu')?.setProperties({ height: menuHeight });
        const layout: OptionMenuLayout = { itemHeight: ITEM_HEIGHT, itemGap: ITEM_GAP, menuHeight };
        this._inputDropdown.renderDynamic(doc, options, layout, () => this._refresh());
    }

    private _selectInput(type: string, choice: InputChoice): void {
        if (choice === this._input) return;
        this._input = choice;
        saveSavedInput(type, choice);
        this._startInput();
        this._refresh();
    }

    // The device dropdown lists Default plus every input the browser reports.
    private _wireMicDropdown(doc: UIKitDocument): void {
        const options: { id: string | undefined; label: string }[] = [{ id: undefined, label: 'Default' }, ...this._devices];
        const selected = options.find(o => o.id === this._deviceId) ?? options[0];
        this._micDropdown.setTriggerLabel(doc, selected.label, 'option-label');
        const shown = Math.min(options.length, MAX_MENU_ITEMS);
        const menuHeight = shown * ITEM_HEIGHT + (shown - 1) * ITEM_GAP + MENU_PADDING;
        doc.getElementById('su-mic-menu')?.setProperties({ height: menuHeight });
        this._micDropdown.renderDynamic(
            doc,
            options.map(o => ({ label: o.label, selected: o === selected, onSelect: () => this._selectDevice(o.id) })),
            { itemHeight: ITEM_HEIGHT, itemGap: ITEM_GAP, menuHeight },
            () => this._refresh(),
        );
    }

    private _hasExternalMic(): boolean {
        return this._devices.some(d => !isBuiltInRoute(d.label, this._profile));
    }

    // True once the list is known and the open input is one of the headset's own routes.
    private _weakMic(): boolean {
        if (!this._profile.headsetWarning || !this._devicesListed || this._devices.length === 0) return false;
        const active = this._devices.find(d => d.id === this._deviceId);
        return !active || isBuiltInRoute(active.label, this._profile);
    }

    private _renderCard(doc: UIKitDocument, ctx: SetupContext): void {
        const state = this._cardState();
        const micReady = state === 'micReady' && micSource.current !== null && !this._appBlocked;
        // A granted mic that is still opening shows nothing yet, so the wrong card never flashes.
        const pending = state === 'checking' || (state === 'micReady' && !micReady && !this._appBlocked);
        const appBlocked = this._input === 'mic' && this._appBlocked && state === 'micReady';

        if (this._showRequirements && this._hasExternalMic()) this._showRequirements = false;
        const requirements = micReady && this._showRequirements && !!this._profile.requirements;

        const checklist = state === 'midiConnect' || state === 'midiPress' || state === 'midiDone';
        this._setDisplay(doc, 'su-req-card', requirements);
        this._setDisplay(doc, 'su-mic-card', micReady && !requirements);
        this._setDisplay(doc, 'su-midi-card', checklist);
        const generic = !pending && !micReady && !checklist;
        this._setDisplay(doc, 'su-card', generic);

        if (checklist) this._renderChecklist(doc, state);
        else if (requirements) this._renderRequirements(doc);
        else if (micReady) this._renderMicCard(doc, ctx);
        else if (generic) this._renderGeneric(doc, ctx, appBlocked ? XR_MIC_APP_BLOCKED : cardCopy(state, 'xr'), state, appBlocked);
    }

    private _renderGeneric(doc: UIKitDocument, ctx: SetupContext, copy: CardCopy, state: SetupCardState, appBlocked: boolean): void {
        doc.getElementById('su-card-title')?.setProperties({ text: copy.title });
        for (let i = 0; i < CARD_LINE_SLOTS; i++) {
            const line = copy.lines[i];
            const el = doc.getElementById(`su-card-l${i + 1}`);
            el?.setProperties({ display: line ? 'flex' : 'none' });
            if (line) el?.setProperties({ text: line });
        }
        this._setDisplay(doc, 'su-card-btn', !!copy.button);
        if (!copy.button) return;
        doc.getElementById('su-card-btn-label')?.setProperties({ text: copy.button });
        // Prompt makes the request, which ends the session. Blocked just leaves VR.
        this._setClick(doc, 'su-card-btn', () => {
            if (state === 'micPrompt') this._requestMic();
            else if (state === 'midiPrompt') void midiSource.request();
            else if (state === 'midiBlocked') ctx.onExitVR('midi');
            else ctx.onExitVR(state === 'micBlocked' && !appBlocked ? 'mic' : null);
        });
    }

    // Rings and the check come from the shared checklist copy. A step not reached is dim.
    private _renderChecklist(doc: UIKitDocument, state: SetupCardState): void {
        const copy = cardCopy(state, 'xr');
        this._setLive(doc, 'su-midi-req', { display: copy.lines[0] ? 'flex' : 'none', text: copy.lines[0] ?? '' });
        copy.checklist.forEach((row, i) => {
            const n = i + 1;
            this._setLive(doc, `su-chk${n}-label`, { text: row.label, color: row.mark === 'todo' ? '#8b8b8b' : '#ffffff' });
            this._setLive(doc, `su-chk${n}-hint`, { display: row.hint ? 'flex' : 'none', text: row.hint });
            this._setDisplay(doc, `su-chk${n}-done`, row.mark === 'done');
            this._setLive(doc, `su-chk${n}-ring`, {
                display: row.mark === 'done' ? 'none' : 'flex',
                borderColor: row.mark === 'todo' ? '#555555' : '#ffffff',
            });
        });
    }

    private _renderRequirements(doc: UIKitDocument): void {
        const req = this._profile.requirements;
        if (!req) return;
        doc.getElementById('su-req-title')?.setProperties({ text: req.title });
        const ids = [['su-req-i1', ['su-req-i1d1', 'su-req-i1d2']], ['su-req-i2', ['su-req-i2d1']]] as const;
        ids.forEach(([id, details], i) => {
            doc.getElementById(id)?.setProperties({ text: req.items[i]?.label ?? '' });
            details.forEach((detailId, j) => doc.getElementById(detailId)?.setProperties({ text: this._ascii(req.items[i]?.details[j] ?? '') }));
        });
        doc.getElementById('su-req-foot')?.setProperties({ text: this._ascii(req.footer) });
    }

    private _renderMicCard(doc: UIKitDocument, ctx: SetupContext): void {
        this._wireMicDropdown(doc);
        const warn = this._weakMic() ? this._profile.headsetWarning : null;
        // The headset mic warning replaces Gain and Tune, since tuning a mic that can't hear is no use.
        this._setDisplay(doc, 'su-gain-row', !warn);
        this._setDisplay(doc, 'su-warn', !!warn);
        if (warn) {
            doc.getElementById('su-warn-title')?.setProperties({ text: this._ascii(warn.title) });
            doc.getElementById('su-warn-line')?.setProperties({ text: this._ascii(warn.line) });
            this._setClick(doc, 'su-warn-info', () => this._openModal(doc, ctx, 'steps'));
        } else {
            this._applyGain(doc);
            this._wireGainDrag(doc);
        }
        const tune = !warn && !!ctx.part.tuningOffsets;
        this._setDisplay(doc, 'su-tune', tune);
        if (tune) this._setClick(doc, 'su-tune', ctx.onTune);
    }

    private _applyGain(doc: UIKitDocument): void {
        const pct = ((this._gain - MIN_GAIN) / (MAX_GAIN - MIN_GAIN)) * 100;
        doc.getElementById('su-gain-fill')?.setProperties({ width: `${pct}%` });
        doc.getElementById('su-gain-thumb')?.setProperties({ positionLeft: `${pct}%` });
        doc.getElementById('su-gain-val')?.setProperties({ text: `${this._gain}x` });
    }

    // Tap or drag anywhere on the slider, with capture so the drag survives leaving the thin track.
    private _wireGainDrag(doc: UIKitDocument): void {
        const slider = doc.getElementById('su-gain-slider');
        if (!slider) return;
        let dragging = false;

        const setFromPointer = (e: WorldPointerEvent): void => {
            if (!e.point) return;
            const f = Math.max(0, Math.min(slider.worldToLocal(e.point.clone()).x + 0.5, 1));
            const gain = Math.round((MIN_GAIN + f * (MAX_GAIN - MIN_GAIN)) / GAIN_STEP) * GAIN_STEP;
            if (gain === this._gain) return;
            this._gain = gain;
            micSource.setGain(gain);
            this._applyGain(doc);
        };

        slider.setProperties({
            onPointerDown: (e: WorldPointerEvent) => {
                dragging = true;
                e.currentTarget?.setPointerCapture?.(e.pointerId);
                setFromPointer(e);
            },
            onPointerMove: (e: WorldPointerEvent) => { if (dragging) setFromPointer(e); },
            onPointerUp: (e: WorldPointerEvent) => {
                if (!dragging) return;
                dragging = false;
                e.currentTarget?.releasePointerCapture?.(e.pointerId);
                const s = loadSettings();
                s.inputGain = this._gain;
                saveSettings(s);
            },
        });
    }

    // ── Play and modals ─────────────────────────────────────────────────────

    private _play(doc: UIKitDocument, ctx: SetupContext): void {
        const res = setupPlay(this._inputs());
        // A site-allowed mic that the headset blocks is as unready as a denied one.
        if (this._input === 'mic' && this._appBlocked) { this._openModal(doc, ctx, 'notReady', 'Mic'); return; }
        if (res.action === 'fixOrSkip') { this._openModal(doc, ctx, 'notReady', res.name); return; }
        this._start(doc, ctx);
    }

    // An external mic mutes the speakers, so remind once per page session before starting.
    private _start(doc: UIKitDocument, ctx: SetupContext): void {
        const active = this._devices.find(d => d.id === this._deviceId);
        const external = this._input === 'mic' && !!micSource.current && !!active && !isBuiltInRoute(active.label, this._profile);
        if (this._profile.bluetoothReminder && external && !reminderShown) {
            reminderShown = true;
            this._openModal(doc, ctx, 'bluetooth');
            return;
        }
        ctx.onPlay();
    }

    // Fix returns to the card, Skip plays unscored and keeps the saved Input.
    private _openModal(doc: UIKitDocument, ctx: SetupContext, modal: Modal, name: 'Mic' | 'MIDI' = 'Mic'): void {
        this._setDisplay(doc, 'su-modal-notready', modal === 'notReady');
        this._setDisplay(doc, 'su-modal-steps', modal === 'steps');
        this._setDisplay(doc, 'su-modal-bt', modal === 'bluetooth');
        if (modal === 'notReady') {
            const copy = notReadyCopy(name);
            doc.getElementById('su-modal-title')?.setProperties({ text: this._ascii(copy.title) });
            doc.getElementById('su-modal-line')?.setProperties({ text: copy.line });
            this._setClick(doc, 'su-fix', () => this._closeModal(doc));
            this._setClick(doc, 'su-skip', () => { this._closeModal(doc); ctx.onPlay(); });
        } else if (modal === 'steps') {
            const w = this._profile.headsetWarning;
            doc.getElementById('su-steps-title')?.setProperties({ text: w?.stepsTitle ?? '' });
            doc.getElementById('su-steps-l1')?.setProperties({ text: this._ascii(w?.steps[0] ?? '') });
            doc.getElementById('su-steps-l2')?.setProperties({ text: this._ascii(w?.steps[1] ?? '') });
            this._setClick(doc, 'su-steps-ok', () => this._closeModal(doc));
        } else {
            const b = this._profile.bluetoothReminder;
            doc.getElementById('su-bt-title')?.setProperties({ text: b?.title ?? '' });
            doc.getElementById('su-bt-l1')?.setProperties({ text: b?.lines[0] ?? '' });
            doc.getElementById('su-bt-l2')?.setProperties({ text: b?.lines[1] ?? '' });
            doc.getElementById('su-bt-play-label')?.setProperties({ text: b?.button ?? 'Play' });
            this._setClick(doc, 'su-bt-play', () => { this._closeModal(doc); ctx.onPlay(); });
        }
        this._setDisplay(doc, 'su-scrim', true);
    }

    private _closeModal(doc: UIKitDocument): void {
        this._setDisplay(doc, 'su-scrim', false);
    }

    // ASCII apostrophe, since the glyph atlas doesn't cover the typographic one.
    private _ascii(text: string): string {
        return text.replace(/’/g, "'");
    }

    private _setDisplay(doc: UIKitDocument, id: string, visible: boolean): void {
        this._setLive(doc, id, { display: visible ? 'flex' : 'none' });
    }

    private _setClick(doc: UIKitDocument, id: string, onClick: () => void): void {
        doc.getElementById(id)?.setProperties({ onClick });
    }

    // Writes properties only when they changed, so the per-frame meter and re-renders stay cheap.
    private _setLive(doc: UIKitDocument, id: string, props: Record<string, unknown>): void {
        const key = JSON.stringify(props);
        if (this._lastLive.get(id) === key) return;
        this._lastLive.set(id, key);
        doc.getElementById(id)?.setProperties(props);
    }
}
