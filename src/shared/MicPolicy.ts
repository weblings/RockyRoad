import type { HeadsetProfile } from './HeadsetProfile';
import { shortMicLabel } from './MicLabel';

// Pure mic rules shared by the XR tuner and the Setup mic card. No DOM, so tests drive it directly.

export type MicState = 'waiting' | 'prompt' | 'ready' | 'siteBlocked' | 'appBlocked';
type Perm = PermissionState | null;

export interface InputDevice { id: string; label: string }
export interface DeviceInfo { kind: string; deviceId: string; label: string }

// A granted mic opens in about 75ms on Quest. Pending this long means the OS Browser toggle is off.
export const MIC_TIMEOUT_MS = 500;
// A switch to another input can be slow (USB), so the first reopen gets longer.
export const MIC_REOPEN_TIMEOUT_MS = 3000;
export const INPUT_POLL_MS = 1000;
export const PERM_RECHECK_MS = 1000;

export const micOpenTimeoutMs = (opened: boolean): number => opened ? MIC_REOPEN_TIMEOUT_MS : MIC_TIMEOUT_MS;

export function isBuiltInRoute(label: string, profile: HeadsetProfile): boolean {
    return profile.builtInRouteLabels.includes(label.trim().toLowerCase());
}

/** Changes when an audio input is added or removed, so a poll can skip identical lists. */
export function inputSignature(devices: readonly DeviceInfo[]): string {
    return devices.filter(d => d.kind === 'audioinput').map(d => d.deviceId).join('|');
}

export interface InputsResult {
    inputs: InputDevice[];
    activeId: string | undefined;
    userPicked: boolean;
    lost: boolean;
    /** select and restart both reopen the mic. refresh only redraws. */
    action: 'select' | 'restart' | 'refresh';
}

/** Applies a fresh device list: drops the 'default' alias, falls back from an unplugged input, auto-selects an external one. */
export function reconcileInputs(
    devices: readonly DeviceInfo[], active: { id: string | undefined; userPicked: boolean }, profile: HeadsetProfile,
): InputsResult {
    const inputs = devices
        .filter(d => d.kind === 'audioinput' && d.deviceId !== 'default')
        .map(d => ({ id: d.deviceId, label: shortMicLabel(d.label) || d.deviceId }));
    const lost = active.id !== undefined && !inputs.some(i => i.id === active.id);
    let { id: activeId, userPicked } = active;
    if (lost) { userPicked = false; activeId = undefined; }
    const external = profile.autoSelectExternal ? inputs.find(i => !isBuiltInRoute(i.label, profile)) : undefined;
    if (external && !userPicked && activeId === undefined) {
        return { inputs, activeId: external.id, userPicked, lost, action: 'select' };
    }
    return { inputs, activeId, userPicked, lost, action: lost ? 'restart' : 'refresh' };
}

/** A known prompt skips the automatic request so the card shows instead. */
export const startsAtPrompt = (state: Perm): boolean => state === 'prompt';

/** Open still pending while the site is allowed means the OS Browser toggle is off. Otherwise the prompt is unanswered. */
export const openHangState = (state: Perm): MicState => state === 'granted' ? 'appBlocked' : 'prompt';

/** A stored site denial reads denied. Anything else points at the OS-level toggle. */
export const openFailureState = (state: Perm): MicState => state === 'denied' ? 'siteBlocked' : 'appBlocked';

/** A request that hangs: granted reads as an OS block, denied as a site block, a pending prompt is the user still answering. */
export function requestHangState(state: Perm): MicState | null {
    if (state === 'granted') return 'appBlocked';
    if (state === 'denied') return 'siteBlocked';
    return null;
}

export const requestFailureState = (state: Perm): MicState =>
    state === 'denied' ? 'siteBlocked' : state === 'prompt' ? 'prompt' : 'appBlocked';

/** The user can change the site permission outside VR while a card is up. Returns the state to move to, or null to stay. */
export function recheckedState(current: MicState, state: Perm): MicState | null {
    if (current !== 'siteBlocked' && current !== 'prompt') return null;
    if (state === 'granted') return 'waiting';
    if (state === 'prompt' && current === 'siteBlocked') return 'prompt';
    if (state === 'denied' && current === 'prompt') return 'siteBlocked';
    return null;
}
