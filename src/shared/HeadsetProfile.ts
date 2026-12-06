import { BUILT_IN_LABELS, isQuestUserAgent } from './MicLabel';

// One entry per headset family, so a later headset adds a profile instead of editing screens.

export interface RequirementsCard {
    title: string;
    items: readonly string[];
    footer: string;
}

/** Behind the one (i) on the requirements card and the headset warning. Fixed layout, see ui/setup-info.uikitml. */
export interface SetupInfo {
    title: string;
    lines: readonly string[];
}

export interface HeadsetWarning {
    title: string;
    line: string;
}

export interface BluetoothReminder {
    title: string;
    lines: readonly string[];
    button: string;
}

export interface HeadsetProfile {
    quest: boolean;
    /** Audio routes the browser lists as inputs that are the headset's own. Empty when unknown. */
    builtInRouteLabels: readonly string[];
    requirements: RequirementsCard | null;
    headsetWarning: HeadsetWarning | null;
    setupInfo: SetupInfo | null;
    bluetoothReminder: BluetoothReminder | null;
    /** Pick an external input automatically when one appears. */
    autoSelectExternal: boolean;
}

const QUEST_PROFILE: HeadsetProfile = {
    quest: true,
    builtInRouteLabels: BUILT_IN_LABELS,
    requirements: {
        title: 'Needs both',
        items: ['External mic', 'Bluetooth audio'],
        footer: 'Don\u2019t have both? Just select Play.',
    },
    headsetWarning: {
        title: 'Headset mic can\u2019t hear instruments',
        line: 'Plug in a USB mic, then pick it in Mic.',
    },
    setupInfo: {
        title: 'External mic',
        lines: [
            '1. Plug mic into headset USB-C port',
            '2. Pick it in Mic.',
            'Not listed? Settings > Experimental >',
            'External Microphone, then',
            'restart headset.',
            '3. Connect Bluetooth audio.',
            'External mic mutes headset speakers.',
        ],
    },
    bluetoothReminder: {
        title: 'Bluetooth Audio Reminder',
        lines: ['External mic mutes headset speaker', 'Pair Bluetooth audio to hear music'],
        button: 'Play',
    },
    autoSelectExternal: true,
};

// The external mic finding is from the Quest 3 alone, so everything else gets the plain headset mic card.
const PLAIN_PROFILE: HeadsetProfile = {
    quest: false,
    builtInRouteLabels: [],
    requirements: null,
    headsetWarning: null,
    setupInfo: null,
    bluetoothReminder: null,
    autoSelectExternal: false,
};

export function headsetProfile(userAgent: string): HeadsetProfile {
    return isQuestUserAgent(userAgent) ? QUEST_PROFILE : PLAIN_PROFILE;
}
