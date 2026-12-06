// Mic device list and Gain slider shared by the Setup and Tuner screens.
import { shortMicLabel } from "../shared/MicLabel";
import { loadSettings, saveSettings } from "../shared/Settings";
import { micSource } from "../shared/MicSource";

function esc(s: string): string {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Fills the select with the audio inputs and shows the one in use. Leaves Default mic if listing fails. */
export async function populateMicDevices(sel: HTMLSelectElement): Promise<void> {
    try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const inputs = devices.filter(d => d.kind === 'audioinput');
        sel.innerHTML = '<option value="">Default mic</option>' +
            inputs.map(d => `<option value="${esc(d.deviceId)}">${esc(shortMicLabel(d.label) || d.deviceId)}</option>`).join('');
        sel.value = micSource.selectedDeviceId ?? '';
    } catch { /* leave default */ }
}

/** Reopens the mic on the chosen device whenever the select changes. */
export function bindMicDevice(sel: HTMLSelectElement): void {
    sel.addEventListener('change', async () => { await micSource.setDevice(sel.value || undefined); });
}

/** Paints the slider fill, keeps the label and saved gain in step, and calls onGain with each value. */
export function bindGainSlider(slider: HTMLInputElement, label: HTMLElement | null, onGain?: (v: number) => void): void {
    const paint = () => {
        const min = Number(slider.min), max = Number(slider.max);
        slider.style.setProperty('--slider-percent', `${((Number(slider.value) - min) / (max - min)) * 100}%`);
    };
    paint();
    slider.addEventListener('input', () => {
        paint();
        const val = parseFloat(slider.value);
        if (label) label.textContent = `${val}×`;
        micSource.setGain(val);
        const s = loadSettings();
        s.inputGain = val;
        saveSettings(s);
        onGain?.(val);
    });
}

/** Meter fill height and color for the current mic level. */
export function paintMicMeter(fill: HTMLElement): void {
    const rms = micSource.current?.measureRms() ?? 0;
    fill.style.height = `${Math.min(rms * 6, 1) * 100}%`;
    fill.style.background = rms > 0.05 ? '#44CC44' : '#CC8800';
}
