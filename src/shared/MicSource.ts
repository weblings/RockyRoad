// MicSource — single owner of mic permission, stream, device and gain.
// Consumers borrow the shared detector. App releases it at the library.
import type { PitchDetector } from "./PitchDetector";
import { loadSettings } from "./Settings";

class MicSource {
    private stream: MediaStream | null = null;
    private detector: PitchDetector | null = null;
    private pending: Promise<PitchDetector | null> | null = null;
    // Bumped by release() so a request still resolving after it is discarded.
    private generation = 0;
    private deviceId: string | undefined;
    private gain: number | null = null;
    private minRms: number | undefined;
    private minHz: number | undefined;
    private error: unknown = null;

    get current(): PitchDetector | null { return this.detector; }
    get currentStream(): MediaStream | null { return this.stream; }
    get selectedDeviceId(): string | undefined { return this.deviceId; }
    /** Why the last open failed, for logs. */
    get lastError(): unknown { return this.error; }

    // Detection floor for the next open. Undefined keeps the detector default.
    setDetection(opts: { minRms?: number; minHz?: number }): void {
        this.minRms = opts.minRms;
        this.minHz = opts.minHz;
    }

    // Reuses the open detector. Concurrent callers share one prompt. Null if denied or released.
    acquire(): Promise<PitchDetector | null> {
        if (this.detector) return Promise.resolve(this.detector);
        this.pending ??= this.open();
        return this.pending;
    }

    setGain(value: number): void {
        this.gain = value;
        this.detector?.setGain(value);
    }

    // Reopens on the chosen device. The detector instance changes, so callers re-read current.
    async setDevice(deviceId: string | undefined): Promise<PitchDetector | null> {
        this.deviceId = deviceId;
        this.teardown();
        return this.acquire();
    }

    release(): void {
        this.teardown();
    }

    private teardown(): void {
        this.generation++;
        this.detector?.destroy();
        this.detector = null;
        this.stream?.getTracks().forEach(t => t.stop());
        this.stream = null;
        this.pending = null;
    }

    private async open(): Promise<PitchDetector | null> {
        const gen = this.generation;
        let stream: MediaStream | null = null;
        try {
            stream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    deviceId:         this.deviceId ? { exact: this.deviceId } : undefined,
                    echoCancellation: false,
                    noiseSuppression: false,
                    autoGainControl:  false,
                },
            });
            const { PitchDetector } = await import("./PitchDetector");
            const gain = this.gain ?? loadSettings().inputGain ?? 1;
            const det = await PitchDetector.create(undefined, gain, this.minRms, this.minHz, stream);
            if (gen !== this.generation) { det.destroy(); stream.getTracks().forEach(t => t.stop()); return null; }
            this.stream = stream;
            this.detector = det;
            return det;
        } catch (e) {
            this.error = e;
            stream?.getTracks().forEach(t => t.stop());
            return null;
        } finally {
            if (gen === this.generation) this.pending = null;
        }
    }
}

export const micSource = new MicSource();
