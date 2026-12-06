// Piano key outlines as rectangles, shared by every renderer of the keyboard.
// x is in white-key widths from the left edge of MIDI note 0 (C). y runs from the back of the
// keys where black keys attach (0) to the front edge (1).

export interface KeyRect { x0: number; x1: number; y0: number; y1: number }

export const BLACK_KEY_WIDTH = 0.585;
export const BLACK_KEY_LENGTH = 0.656;

// Black key center minus its nominal white-key boundary, measured from the piano image.
const BLACK_OFFSET: Record<number, number> = { 1: -0.075, 3: 0.127, 6: -0.113, 8: 0.024, 10: 0.18 };
// Black key nominal boundary, in white keys from the octave start.
const BLACK_NOMINAL: Record<number, number> = { 1: 1, 3: 2, 6: 4, 8: 5, 10: 6 };
// Left edge of each white key, in white keys from the octave start.
const WHITE_LEFT: Record<number, number> = { 0: 0, 2: 1, 4: 2, 5: 3, 7: 4, 9: 5, 11: 6 };

export function isBlackKey(note: number): boolean {
    return (note % 12) in BLACK_NOMINAL;
}

function blackCenter(note: number): number {
    const pc = note % 12;
    return Math.floor(note / 12) * 7 + BLACK_NOMINAL[pc] + BLACK_OFFSET[pc];
}

/** A black key is one rectangle. A white key is a narrow upper part between its black neighbors plus a full-width lower part. */
export function keyRects(note: number): KeyRect[] {
    if (isBlackKey(note)) {
        const c = blackCenter(note);
        return [{ x0: c - BLACK_KEY_WIDTH / 2, x1: c + BLACK_KEY_WIDTH / 2, y0: 0, y1: BLACK_KEY_LENGTH }];
    }
    const left = Math.floor(note / 12) * 7 + WHITE_LEFT[note % 12];
    const right = left + 1;
    const upper0 = isBlackKey(note - 1) ? blackCenter(note - 1) + BLACK_KEY_WIDTH / 2 : left;
    const upper1 = isBlackKey(note + 1) ? blackCenter(note + 1) - BLACK_KEY_WIDTH / 2 : right;
    return [
        { x0: upper0, x1: upper1, y0: 0, y1: BLACK_KEY_LENGTH },
        { x0: left, x1: right, y0: BLACK_KEY_LENGTH, y1: 1 },
    ];
}
