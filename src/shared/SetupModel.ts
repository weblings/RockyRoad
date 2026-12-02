// DOM-free Setup logic shared by the desktop and XR Setup screens: card state, readiness and Play policy.
// Inputs are plain values, so any source (permission poll, MidiSource, mic stream) can feed it.

export type InputChoice = 'none' | 'mic' | 'midi';

export type SetupCardState =
    | 'none'
    | 'checking'
    | 'micPrompt' | 'micBlocked' | 'micReady'
    | 'midiUnsupported' | 'midiPrompt' | 'midiBlocked'
    | 'midiConnect' | 'midiPress' | 'midiDone';

export interface SetupInputs {
    input: InputChoice;
    /** Permission for the chosen input. null while the first read is pending. */
    permission: PermissionState | null;
    /** Web MIDI exists in this browser. Ignored unless input is midi. */
    midiSupported: boolean;
    /** The mic stream is open. */
    micStreamOpen: boolean;
    /** MIDI input ports currently connected. */
    midiPortCount: number;
    /** A Note On arrived since the keyboard connected. */
    firstNoteSeen: boolean;
}

/** Choices the Input dropdown offers for a part. Keys alone can use MIDI. */
export function allowedInputs(instrumentType: string): readonly InputChoice[] {
    return instrumentType === 'Keys' ? ['none', 'mic', 'midi'] : ['none', 'mic'];
}

export function setupCardState(s: SetupInputs): SetupCardState {
    if (s.input === 'none') return 'none';
    if (s.input === 'midi' && !s.midiSupported) return 'midiUnsupported';
    if (s.permission === null) return 'checking';
    if (s.input === 'mic') {
        return s.permission === 'granted' ? 'micReady' : s.permission === 'denied' ? 'micBlocked' : 'micPrompt';
    }
    if (s.permission === 'denied') return 'midiBlocked';
    if (s.permission !== 'granted') return 'midiPrompt';
    if (s.midiPortCount <= 0) return 'midiConnect';
    return s.firstNoteSeen ? 'midiDone' : 'midiPress';
}

/** Ready means the mic stream is open (a built-in mic counts) or the first MIDI key press arrived. */
export function inputReady(state: SetupCardState, micStreamOpen: boolean): boolean {
    if (state === 'micReady') return micStreamOpen;
    return state === 'midiDone';
}

export interface PlayPlan {
    /** Hit visuals need a ready input. Otherwise the song plays unscored. */
    hitVisuals: boolean;
}

/** Song page Play: never a modal, an unready or None input just plays without hit visuals. */
export function songPlay(s: SetupInputs): PlayPlan {
    return { hitVisuals: inputReady(setupCardState(s), s.micStreamOpen) };
}

// Permission, no keyboard and no key press states. Unsupported and checking play unscored.
const FIX_OR_SKIP_STATES: readonly SetupCardState[] = [
    'micPrompt', 'micBlocked', 'midiPrompt', 'midiBlocked', 'midiConnect', 'midiPress',
];

export type SetupPlay = { action: 'play'; plan: PlayPlan } | { action: 'fixOrSkip'; name: 'Mic' | 'MIDI' };

/** Setup Play: opens Fix or Skip only for those states. A mic that is granted but still opening just plays. */
export function setupPlay(s: SetupInputs): SetupPlay {
    if (FIX_OR_SKIP_STATES.includes(setupCardState(s))) {
        return { action: 'fixOrSkip', name: s.input === 'mic' ? 'Mic' : 'MIDI' };
    }
    return { action: 'play', plan: songPlay(s) };
}
