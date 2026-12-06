// Dev recording of a guitar run (raw mic audio plus song-time sync) for tools/chord-eval.ts.

import type { PitchDetector } from './PitchDetector';
import type { ChordEvent } from './ChordCheck';
import { debugAudio, debugLog } from './DebugLog';

const MAX_SECS = 120;
const SYNC_MS = 250;

export class ChordRunRecorder {
    private detector: PitchDetector | null = null;
    private lastSync = 0;
    // Names this take's WAV, since one page session can hold several.
    private audioName = '';
    private readonly events: ChordEvent[];

    constructor(events: ChordEvent[]) { this.events = events; }

    tick(det: PitchDetector | null, label: string, sec: number, playing: boolean): void {
        if (!det) return;
        if (!this.detector) {
            this.detector = det;
            det.startCapture(MAX_SECS);
            this.audioName = `chords-${Math.round(performance.now())}`;
            debugLog('chord-frames', 'chord-run-start', {
                label, audio: this.audioName, rate: det.sampleRate, settings: det.trackSettings, events: this.events,
            });
        }
        const now = performance.now();
        if (now - this.lastSync < SYNC_MS) return;
        this.lastSync = now;
        debugLog('chord-frames', 'chord-sync', { sec, playing, samples: this.detector.capturedSamples });
    }

    end(): void {
        const pcm = this.detector?.stopCapture();
        if (pcm && this.detector) debugAudio('chord-frames', this.audioName, pcm, this.detector.sampleRate);
        this.detector = null;
    }
}
