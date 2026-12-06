// Drops Chrome's trailing hardware id, e.g. "Mic (046d:0825)" -> "Mic", so collapsed names stay short.
export function shortMicLabel(label: string): string {
    return label.replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i, '');
}

// Quest lists its own audio routes as inputs. Anything else is an external mic.
export const BUILT_IN_LABELS = ['default', 'speakerphone', 'headset earpiece'];
// Quest and Horizon OS browsers. The one place this user agent check lives.
export const isQuestUserAgent = (ua: string): boolean => /OculusBrowser|Quest/i.test(ua);

export function isBuiltInMic(label: string): boolean {
    return BUILT_IN_LABELS.includes(label.trim().toLowerCase());
}
