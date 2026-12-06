// Persistent user settings — stored as a single JSON blob in localStorage.
// All screens that read or write settings import loadSettings / saveSettings.

import { allowedInputs, type InputChoice } from './SetupModel';

const SETTINGS_KEY = 'chartplayer-settings';

export interface Settings {
    skipIntro: boolean;         // seek to first note on song load
    boldText: boolean;          // high-contrast #E8E8E8 labels (default on)
    invertStrings: boolean;     // flip string order vertically
    leftyMode: boolean;         // mirror the fretboard horizontally
    noteNumbersDesktop: number;  // desktop: fret-number label size, 0–2 (0%–200%; 0 = hidden, default 1 = 100%)
    noteNumbersXR: number;       // xr: fret-number label size, 0–2 (0%–200%; default 0 — clutter in the small volume)
    guitarHighwayScale: number; // xr guitar: highway size multiplier, 0.25–3 in 0.25 steps (default 1.75)
    tunerAutoAdvance: boolean;  // auto-proceed after "In tune!" (default on)
    inputGain: number;          // mic gain multiplier 1–8 (default 1)
    fullKeyboard: boolean;      // keys: always show full 88-key range (default on)
    keysTopDown: boolean;       // keys: top-down piano-roll camera (default on)
    keysRightHandColor: string; // hex color for right-hand notes
    keysLeftHandColor: string;  // hex color for left-hand notes
    remoteServerUrl: string;    // base URL for the remote song server; empty = none
    lastInstrumentType: string | null; // InstrumentType of the last-played part, shared XR/desktop
    savedInput: Record<string, InputChoice>; // Setup Input per InstrumentType; a missing key means none
}

const DEFAULTS: Settings = {
    skipIntro: false,
    boldText: true,
    invertStrings: false,
    leftyMode: false,
    noteNumbersDesktop: 1,
    noteNumbersXR: 0,
    guitarHighwayScale: 1.75,
    tunerAutoAdvance: true,
    inputGain: 1,
    fullKeyboard: true,
    keysTopDown: true,
    keysRightHandColor: '#2E71D6',  // blue
    keysLeftHandColor: '#E33737', // red
    remoteServerUrl: '',
    lastInstrumentType: null,
    savedInput: {},
};

export function loadSettings(): Settings {
    try {
        const raw = localStorage.getItem(SETTINGS_KEY);
        if (raw) {
            const s: Settings = { ...DEFAULTS, ...JSON.parse(raw) };
            // Pure black is an unpopulated color input, not a user choice.
            if (!s.keysRightHandColor || s.keysRightHandColor.toLowerCase() === '#000000') s.keysRightHandColor = DEFAULTS.keysRightHandColor;
            if (!s.keysLeftHandColor  || s.keysLeftHandColor.toLowerCase()  === '#000000') s.keysLeftHandColor  = DEFAULTS.keysLeftHandColor;
            s.savedInput = cleanSavedInput(s.savedInput);
            return s;
        }
    } catch { /* corrupt data — fall through to defaults */ }
    return { ...DEFAULTS, savedInput: {} };
}

// Drops anything that is not a known choice, so a hand-edited blob can't reach the Setup model.
function cleanSavedInput(raw: unknown): Record<string, InputChoice> {
    const out: Record<string, InputChoice> = {};
    if (!raw || typeof raw !== 'object') return out;
    for (const [type, choice] of Object.entries(raw)) {
        if (choice === 'none' || choice === 'mic' || choice === 'midi') out[type] = choice;
    }
    return out;
}

// The saved Input for a part. A choice the part can't offer (midi on guitar) reads as none.
export function loadSavedInput(instrumentType: string): InputChoice {
    const choice = loadSettings().savedInput[instrumentType] ?? 'none';
    return allowedInputs(instrumentType).includes(choice) ? choice : 'none';
}

export function saveSavedInput(instrumentType: string, choice: InputChoice): void {
    const s = loadSettings();
    s.savedInput[instrumentType] = choice;
    saveSettings(s);
}

export function saveSettings(s: Settings): void {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
}
