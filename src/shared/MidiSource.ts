// MidiSource - single owner of MIDI access, the input port list, hot-plug and Note On events.
// Twin of MicSource. Only request() can raise a permission prompt.
import { permissionState, type PermissionsHost } from "./PermissionState";

export type MidiState = 'unknown' | 'unsupported' | 'prompt' | 'denied' | 'no-device' | 'connected' | 'first-note';
export interface MidiStatus { state: MidiState; ports: readonly string[] }
export interface MidiNoteEvent { note: number; velocity: number; channel: number; port: string; timeStamp: number }

/** Navigator slice so tests can fake it. */
export interface MidiHost extends PermissionsHost { requestMIDIAccess?: () => Promise<MIDIAccess> }

const NOTE_ON = 0x90;
const NOTE_OFF = 0x80;

export class MidiSource {
    private access: MIDIAccess | null = null;
    private pending: Promise<void> | null = null;
    // Bumped by release() so a request still resolving after it is discarded.
    private generation = 0;
    private denied = false;
    private permission: 'prompt' | 'denied' | 'granted' | null = null;
    private gotNote = false;
    private status: MidiStatus = { state: 'unknown', ports: [] };
    private statusSubs = new Set<(s: MidiStatus) => void>();
    private noteSubs = new Set<(e: MidiNoteEvent) => void>();

    private readonly host: MidiHost | undefined;

    constructor(host: MidiHost | undefined = globalThis.navigator) { this.host = host; }

    get current(): MidiStatus { return this.status; }

    /** Notes currently down, on any channel and port. Same Set instance for the source's lifetime. */
    readonly held = new Set<number>();

    /** Calls cb on every status change. Returns an unsubscribe. */
    subscribe(cb: (s: MidiStatus) => void): () => void {
        this.statusSubs.add(cb);
        return () => { this.statusSubs.delete(cb); };
    }

    /** Calls cb for every Note On with velocity above 0, on any channel and port. */
    onNote(cb: (e: MidiNoteEvent) => void): () => void {
        this.noteSubs.add(cb);
        return () => { this.noteSubs.delete(cb); };
    }

    // Reads the permission and opens access only when already granted, so it never prompts.
    refresh(): Promise<void> {
        if (!this.host || !('requestMIDIAccess' in this.host)) { this.publish(); return Promise.resolve(); }
        if (this.access) return Promise.resolve();
        this.pending ??= this.read();
        return this.pending;
    }

    // The only path that can raise a prompt. Call it from a user press.
    request(): Promise<void> {
        if (!this.host || !('requestMIDIAccess' in this.host)) { this.publish(); return Promise.resolve(); }
        if (this.access) return Promise.resolve();
        this.pending ??= this.open();
        return this.pending;
    }

    release(): void {
        this.generation++;
        this.detach();
        this.access = null;
        this.pending = null;
        this.denied = false;
        this.permission = null;
        this.gotNote = false;
        this.held.clear();
        this.status = { state: 'unknown', ports: [] };
        this.statusSubs.forEach(cb => cb(this.status));
    }

    private async read(): Promise<void> {
        const gen = this.generation;
        const state = await permissionState('midi', this.host);
        if (gen !== this.generation) return;
        this.permission = state === 'granted' || state === 'denied' ? state : 'prompt';
        this.denied = state === 'denied';
        if (state === 'granted') { await this.open(); return; }
        this.pending = null;
        this.publish();
    }

    private async open(): Promise<void> {
        const gen = this.generation;
        try {
            const access = await this.host!.requestMIDIAccess!();
            if (gen !== this.generation) return;
            this.access = access;
            this.permission = 'granted';
            this.denied = false;
            access.onstatechange = () => this.scan();
            this.scan();
        } catch {
            if (gen !== this.generation) return;
            this.denied = true;
            this.permission = 'denied';
            this.publish();
        } finally {
            if (gen === this.generation) this.pending = null;
        }
    }

    private inputs(): MIDIInput[] {
        const out: MIDIInput[] = [];
        this.access?.inputs.forEach(i => { if (i.state !== 'disconnected') out.push(i); });
        return out;
    }

    private scan(): void {
        const inputs = this.inputs();
        if (inputs.length === 0) { this.gotNote = false; this.held.clear(); }
        inputs.forEach(i => { i.onmidimessage = e => this.onMessage(i, e); });
        this.publish();
    }

    private onMessage(input: MIDIInput, e: MIDIMessageEvent): void {
        const [status = 0, note = 0, velocity = 0] = e.data ?? [];
        const kind = status & 0xf0;
        if (kind === NOTE_OFF || (kind === NOTE_ON && velocity === 0)) { this.held.delete(note); return; }
        if (kind !== NOTE_ON) return;
        this.held.add(note);
        const ev: MidiNoteEvent = { note, velocity, channel: (status & 0x0f) + 1, port: input.name ?? '', timeStamp: e.timeStamp };
        if (!this.gotNote) { this.gotNote = true; this.publish(); }
        this.noteSubs.forEach(cb => cb(ev));
    }

    private detach(): void {
        this.inputs().forEach(i => { i.onmidimessage = null; });
        if (this.access) this.access.onstatechange = null;
    }

    private compute(): MidiStatus {
        if (!this.host || !('requestMIDIAccess' in this.host)) return { state: 'unsupported', ports: [] };
        if (this.access) {
            const ports = this.inputs().map(i => i.name ?? '');
            const state = ports.length === 0 ? 'no-device' : this.gotNote ? 'first-note' : 'connected';
            return { state, ports };
        }
        if (this.denied) return { state: 'denied', ports: [] };
        if (this.permission === 'prompt') return { state: 'prompt', ports: [] };
        return { state: 'unknown', ports: [] };
    }

    private publish(): void {
        const next = this.compute();
        const prev = this.status;
        if (next.state === prev.state && next.ports.length === prev.ports.length && next.ports.every((p, i) => p === prev.ports[i])) return;
        this.status = next;
        this.statusSubs.forEach(cb => cb(next));
    }
}

export const midiSource = new MidiSource();
