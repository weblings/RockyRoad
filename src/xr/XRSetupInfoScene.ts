import type { Entity, UIKitDocument } from "@iwsdk/core";
import { PanelDocument } from "@iwsdk/core";
import type { SetupInfo } from "../shared/HeadsetProfile";

// The external mic info modal (ui/setup-info.uikitml). Its own panel over Setup, so it
// stacks in world depth instead of inside Setup's panel. Layout is fixed, text is from the profile.
export class XRSetupInfoScene {
    show(panelEntity: Entity, info: SetupInfo, onOk: () => void): void {
        const proceed = (doc: UIKitDocument) => {
            doc.getElementById('si-title')?.setProperties({ text: info.title });
            for (let n = 1; n <= 7; n++) {
                // ASCII apostrophe, since the glyph atlas doesn't cover the typographic one.
                const text = (info.lines[n - 1] ?? '').replace(/’/g, "'");
                doc.getElementById(`si-l${n}`)?.setProperties({ text });
            }
            doc.getElementById('si-ok')?.setProperties({ onClick: onOk });
        };
        const poll = () => {
            const doc = panelEntity.getValue(PanelDocument, 'document') as UIKitDocument | null;
            if (doc) { proceed(doc); return; }
            setTimeout(poll, 100);
        };
        poll();
    }
}
