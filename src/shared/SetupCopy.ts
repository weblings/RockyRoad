import { recoverySteps } from './PermissionState';
import type { SetupCardState } from './SetupModel';

// Card text for both Setup screens. Per-platform differences are the desktop Request button versus XR Exit VR.

export type SetupPlatform = 'desktop' | 'xr';
export type ChecklistMark = 'todo' | 'current' | 'done';

export interface CardCopy {
    title: string;
    lines: readonly string[];
    /** Button label, or null when the card has no button. */
    button: string | null;
    /** Unblock steps for the blocked cards. Desktop shows them as the lines, XR on the flat page after Exit VR. */
    steps: readonly string[];
    /** Rows for the MIDI checklist states. */
    checklist: readonly { label: string; hint: string; mark: ChecklistMark }[];
}

const EMPTY: CardCopy = { title: '', lines: [], button: null, steps: [], checklist: [] };
const XR_PROMPT_LINE = 'The prompt shows in the 2D browser.';
const XR_BLOCKED_LINES = ['Exit VR for the fix steps.', 'They are in the Browser app, not Settings.'];
const DESKTOP_PROMPT_LINE = 'Your browser asks when you continue.';

function permissionCard(name: 'Mic' | 'MIDI', kind: 'prompt' | 'blocked', platform: SetupPlatform): CardCopy {
    const desktop = platform === 'desktop';
    if (kind === 'prompt') {
        return {
            ...EMPTY,
            title: `${name} permission needed`,
            lines: [desktop ? DESKTOP_PROMPT_LINE : XR_PROMPT_LINE],
            button: desktop ? `Request ${name === 'Mic' ? 'mic' : 'MIDI'}` : 'Exit VR',
        };
    }
    const steps = recoverySteps(desktop ? 'desktop' : 'quest', name === 'Mic' ? 'microphone' : 'midi');
    return {
        ...EMPTY,
        title: `${name} blocked for this site`,
        lines: desktop ? steps : XR_BLOCKED_LINES,
        button: desktop ? null : 'Exit VR',
        steps,
    };
}

/** XR only: the site allows the mic but the headset's Browser app toggle is off. */
export const XR_MIC_APP_BLOCKED: CardCopy = {
    ...EMPTY,
    title: 'Mic is off for Browser',
    lines: ['Exit VR, then tap Go to Settings.'],
    button: 'Exit VR',
};

function checklist(state: 'midiConnect' | 'midiPress' | 'midiDone'): CardCopy {
    const connect = state === 'midiConnect';
    return {
        ...EMPTY,
        lines: connect ? ['Needs a MIDI keyboard and USB-C cable.'] : [],
        checklist: [
            { label: 'Connect keyboard', hint: connect ? 'Plug it in with the cable.' : '', mark: connect ? 'current' : 'done' },
            {
                label: 'Press any key',
                hint: state === 'midiPress' ? 'Checking it sends notes.' : '',
                mark: connect ? 'todo' : state === 'midiPress' ? 'current' : 'done',
            },
        ],
    };
}

/** Text for a card state. micReady and checking carry no text since the screen draws controls or hides the card. */
export function cardCopy(state: SetupCardState, platform: SetupPlatform): CardCopy {
    switch (state) {
        case 'none': return { ...EMPTY, title: 'Scoring is disabled' };
        case 'micPrompt': return permissionCard('Mic', 'prompt', platform);
        case 'micBlocked': return permissionCard('Mic', 'blocked', platform);
        case 'midiPrompt': return permissionCard('MIDI', 'prompt', platform);
        case 'midiBlocked': return permissionCard('MIDI', 'blocked', platform);
        case 'midiUnsupported': return { ...EMPTY, title: 'MIDI not supported', lines: ['Use Chrome or Edge.'] };
        case 'midiConnect':
        case 'midiPress':
        case 'midiDone': return checklist(state);
        default: return EMPTY;
    }
}

export interface NotReadyCopy { title: string; line: string; fix: string; skip: string }

/** The Fix or Skip modal. The name is Mic or MIDI. */
export function notReadyCopy(name: 'Mic' | 'MIDI'): NotReadyCopy {
    return { title: `${name} isn\u2019t ready`, line: 'Skip scoring?', fix: 'Fix', skip: 'Skip' };
}
