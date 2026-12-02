export type PermissionName = 'microphone' | 'midi';
export type PermissionPlatform = 'desktop' | 'quest';

/** Minimal navigator slice so tests can fake it. */
export interface PermissionsHost { permissions?: { query(d: { name: string }): Promise<{ state: string }> } }
/** Timer slice so tests can drive the poll by hand. */
export interface PollTimers {
    setTimeout(fn: () => void, ms: number): unknown;
    clearTimeout(handle: unknown): void;
}

export const POLL_MS = 1000;
/** Placeholder in desktop steps where the UI draws the site settings icon. */
export const ICON_MARKER = '[icon]';

const defaultTimers: PollTimers = {
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    clearTimeout: handle => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

/** Current state of a permission, or null when the query throws or is unavailable. */
export async function permissionState(name: PermissionName, host: PermissionsHost | undefined = globalThis.navigator): Promise<PermissionState | null> {
    try {
        const status = await host?.permissions?.query({ name });
        return status ? status.state as PermissionState : null;
    } catch {
        return null;
    }
}

/** Reports the first reading and every later change, every intervalMs. Returns a stop function. */
export function pollPermission(
    name: PermissionName,
    onChange: (state: PermissionState | null) => void,
    opts: { intervalMs?: number; host?: PermissionsHost; timers?: PollTimers } = {},
): () => void {
    const { intervalMs = POLL_MS, host, timers = defaultTimers } = opts;
    let stopped = false;
    let handle: unknown;
    let first = true;
    let last: PermissionState | null = null;
    const tick = async () => {
        const state = await permissionState(name, host);
        if (stopped) return;
        if (first || state !== last) { first = false; last = state; onChange(state); }
        if (stopped) return;
        handle = timers.setTimeout(() => { void tick(); }, intervalMs);
    };
    void tick();
    return () => { stopped = true; timers.clearTimeout(handle); };
}

/** Text-only unblock steps per platform and permission, shown when a site is blocked. */
export const RECOVERY_STEPS: Record<PermissionPlatform, Record<PermissionName, readonly string[]>> = {
    desktop: {
        microphone: [`Click the site settings icon ${ICON_MARKER} in the address bar, set Mic to Allow. This page updates on its own.`],
        midi: [`Click the site settings icon ${ICON_MARKER} in the address bar, set MIDI devices to Allow. This page updates on its own.`],
    },
    quest: {
        microphone: ['... (top right) > Settings > Privacy and Security > Website Permissions > Microphone', 'Remove this site from Not Allowed'],
        // Path seen on a Quest 3 2026-11-20. The exact option name is still unverified.
        midi: ['New tab > chrome://settings > Site Settings > All Sites', 'Find this site > MIDI device control & reprogram > Allow'],
    },
};

export function recoverySteps(platform: PermissionPlatform, name: PermissionName): readonly string[] {
    return RECOVERY_STEPS[platform][name];
}
