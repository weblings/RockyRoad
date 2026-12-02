import { BUILT_IN_LABELS, isQuestUserAgent } from './MicLabel';

// One entry per headset family, so a later headset adds a profile instead of editing screens.

export interface RequirementsCard {
    title: string;
    items: readonly { label: string; details: readonly string[] }[];
    footer: string;
}

export interface HeadsetWarning {
    title: string;
    line: string;
    /** Behind the (i) on the plug-in line. */
    stepsTitle: string;
    steps: readonly string[];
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
    bluetoothReminder: BluetoothReminder | null;
    /** Pick an external input automatically when one appears. */
    autoSelectExternal: boolean;
}

const QUEST_PROFILE: HeadsetProfile = {
    quest: true,
    builtInRouteLabels: BUILT_IN_LABELS,
    requirements: {
        title: 'Needs both:',
        items: [
            { label: 'External mic', details: ['Headset mic can\u2019t hear instruments', 'Plugs in to the USB-C port'] },
            { label: 'Bluetooth audio', details: ['External mic mutes the speakers'] },
        ],
        footer: 'Don\u2019t have both? Just select Play.',
    },
    headsetWarning: {
        title: 'Headset mic can\u2019t hear instruments',
        line: 'Plug in a USB mic, then pick it in Mic.',
        stepsTitle: 'Mic not listed?',
        steps: ['Settings > Experimental >', 'External Microphone, then restart headset.'],
    },
    bluetoothReminder: {
        title: 'Bluetooth Audio Reminder',
        lines: ['The external mic mutes the speakers', 'Pair Bluetooth audio to hear music'],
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
    bluetoothReminder: null,
    autoSelectExternal: false,
};

export function headsetProfile(userAgent: string): HeadsetProfile {
    return isQuestUserAgent(userAgent) ? QUEST_PROFILE : PLAIN_PROFILE;
}
