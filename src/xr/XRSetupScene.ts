import type { Entity, UIKitDocument } from "@iwsdk/core";
import { PanelDocument } from "@iwsdk/core";
import type { SongIndexPart } from "../shared/SongIndex";
import { allowedInputs, setupCardState, setupPlay, type InputChoice, type SetupInputs } from "../shared/SetupModel";
import { cardCopy, notReadyCopy } from "../shared/SetupCopy";
import { loadSavedInput, saveSavedInput } from "../shared/Settings";
import { OptionDropdown, type DynamicOption, type OptionMenuLayout } from "./OptionDropdown";

// uikit Setup panel (ui/setup.uikitml): Input choice and its card. Only None is offered
// until the Mic and MIDI cards land, so the card region never shows a state it can't draw.

const INPUT_LABEL: Record<InputChoice, string> = { none: 'None', mic: 'Mic', midi: 'MIDI' };
const XR_OFFERED: readonly InputChoice[] = ['none'];

// Mirrors .option-item/.option-menu-inner in ui/setup.uikitml. Menu height is set per option count.
const ITEM_HEIGHT = 2.2;
const ITEM_GAP = 0.3;
const MENU_PADDING = 0.8;
const CARD_LINE_SLOTS = 3;

export interface SetupContext {
    part: SongIndexPart;
    hasSavedCal: boolean;
    onBack: () => void;
    /** Starts the song. Called for Play and for Skip in the Fix or Skip modal. */
    onPlay: () => void;
    onReposition: () => void;
}

export class XRSetupScene {
    // Resolved once (the panel entity/document persist), then reused across every show().
    private _doc: UIKitDocument | null = null;
    private _input: InputChoice = 'none';

    private _inputDropdown = new OptionDropdown({
        trigger: 'su-input-trigger',
        triggerLabelSlot: 'su-input-trigger-label-slot',
        chevronDown: 'su-input-chevron-down',
        chevronUp: 'su-input-chevron-up',
        menu: 'su-input-menu',
        menuInner: 'su-input-menu-inner',
    });

    show(panelEntity: Entity, ctx: SetupContext): void {
        const saved = loadSavedInput(ctx.part.type);
        this._input = XR_OFFERED.includes(saved) ? saved : 'none';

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

    private _inputs(): SetupInputs {
        return {
            input: this._input, permission: null, midiSupported: false,
            micStreamOpen: false, midiPortCount: 0, firstNoteSeen: false,
        };
    }

    private _render(doc: UIKitDocument, ctx: SetupContext): void {
        const rerender = () => this._render(doc, ctx);

        this._setClick(doc, 'su-back', ctx.onBack);
        this._setDisplay(doc, 'su-recal', ctx.hasSavedCal);
        this._setClick(doc, 'su-recal', ctx.onReposition);
        this._setClick(doc, 'su-play', () => this._play(doc, ctx));
        this._wireInputDropdown(doc, ctx.part.type, rerender);
        this._renderCard(doc);
    }

    private _wireInputDropdown(doc: UIKitDocument, type: string, rerender: () => void): void {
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
        this._inputDropdown.renderDynamic(doc, options, layout, rerender);
    }

    private _selectInput(type: string, choice: InputChoice): void {
        if (choice === this._input) return;
        this._input = choice;
        saveSavedInput(type, choice);
    }

    private _renderCard(doc: UIKitDocument): void {
        const copy = cardCopy(setupCardState(this._inputs()), 'xr');
        doc.getElementById('su-card-title')?.setProperties({ text: copy.title });
        for (let i = 0; i < CARD_LINE_SLOTS; i++) {
            const line = copy.lines[i];
            const el = doc.getElementById(`su-card-l${i + 1}`);
            el?.setProperties({ display: line ? 'flex' : 'none' });
            if (line) el?.setProperties({ text: line });
        }
        this._setDisplay(doc, 'su-card-btn', !!copy.button);
        if (copy.button) doc.getElementById('su-card-btn-label')?.setProperties({ text: copy.button });
    }

    private _play(doc: UIKitDocument, ctx: SetupContext): void {
        const res = setupPlay(this._inputs());
        if (res.action === 'play') { ctx.onPlay(); return; }
        this._openModal(doc, ctx, res.name);
    }

    // Fix returns to the card, Skip plays unscored and keeps the saved Input.
    private _openModal(doc: UIKitDocument, ctx: SetupContext, name: 'Mic' | 'MIDI'): void {
        const copy = notReadyCopy(name);
        // ASCII apostrophe, since the glyph atlas doesn't cover the typographic one.
        doc.getElementById('su-modal-title')?.setProperties({ text: copy.title.replace('\u2019', "'") });
        doc.getElementById('su-modal-line')?.setProperties({ text: copy.line });
        this._setClick(doc, 'su-fix', () => this._closeModal(doc));
        this._setClick(doc, 'su-skip', () => { this._closeModal(doc); ctx.onPlay(); });
        this._setDisplay(doc, 'su-scrim', true);
    }

    private _closeModal(doc: UIKitDocument): void {
        this._setDisplay(doc, 'su-scrim', false);
    }

    private _setDisplay(doc: UIKitDocument, id: string, visible: boolean): void {
        doc.getElementById(id)?.setProperties({ display: visible ? 'flex' : 'none' });
    }

    private _setClick(doc: UIKitDocument, id: string, onClick: () => void): void {
        doc.getElementById(id)?.setProperties({ onClick });
    }
}
