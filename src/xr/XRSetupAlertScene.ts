import type { Entity, UIKitDocument } from "@iwsdk/core";
import { PanelDocument } from "@iwsdk/core";

// The Fix or Skip and Bluetooth reminder modal (ui/setup-alert.uikitml). Its own panel over
// Setup, filled from a spec. One button is the light primary, a second is the dark secondary.

export interface SetupAlert {
    title: string;
    lines: readonly string[];
    /** Dark secondary first, light primary last. One or two. */
    buttons: readonly { label: string; onClick: () => void }[];
}

export class XRSetupAlertScene {
    show(panelEntity: Entity, alert: SetupAlert): void {
        const proceed = (doc: UIKitDocument) => {
            // ASCII apostrophe, since the glyph atlas doesn't cover the typographic one.
            const ascii = (t: string) => t.replace(/’/g, "'");
            doc.getElementById('sa-title')?.setProperties({ text: ascii(alert.title) });
            [1, 2].forEach(n => {
                const text = alert.lines[n - 1];
                doc.getElementById(`sa-l${n}`)?.setProperties({ text: ascii(text ?? ''), display: text ? 'flex' : 'none' });
            });
            const [first, second] = alert.buttons.length > 1 ? alert.buttons : [undefined, alert.buttons[0]];
            ([['sa-b1', first], ['sa-b2', second]] as const).forEach(([id, b]) => {
                doc.getElementById(id)?.setProperties({ display: b ? 'flex' : 'none', onClick: b?.onClick });
                doc.getElementById(`${id}-label`)?.setProperties({ text: b?.label ?? '' });
            });
        };
        const poll = () => {
            const doc = panelEntity.getValue(PanelDocument, 'document') as UIKitDocument | null;
            if (doc) { proceed(doc); return; }
            setTimeout(poll, 100);
        };
        poll();
    }
}
