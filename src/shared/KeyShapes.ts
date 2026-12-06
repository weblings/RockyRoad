// Piano key outlines as rectangles, shared by every renderer of the keyboard.
// x is in white-key widths from the left edge of MIDI note 0 (C). y runs from the back of the
// keys where black keys attach (0) to the front edge (1).

export interface KeyRect { x0: number; x1: number; y0: number; y1: number }

/** Key proportions. Black width is in white-key widths, black length is a fraction of the white key, white length is in white-key widths. */
export interface KeyGeometry { blackWidth: number; blackLength: number; whiteLength: number }

/** Matches the desktop piano image. */
export const IMAGE_KEY_GEOMETRY: KeyGeometry = { blackWidth: 0.585, blackLength: 0.656, whiteLength: 52 * 96 / 800 };

/** Measured on the owner's 88-key piano: white 2 x 10 cm, black 1.5 x 5 cm. */
export const MEASURED_KEY_GEOMETRY: KeyGeometry = { blackWidth: 0.75, blackLength: 0.5, whiteLength: 5 };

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
// The 88-key range. A white key at either end has no black neighbor past it.
const LOWEST_KEY = 21;
const HIGHEST_KEY = 108;

export function keyRects(note: number, g: KeyGeometry = IMAGE_KEY_GEOMETRY): KeyRect[] {
    const half = g.blackWidth / 2;
    if (isBlackKey(note)) {
        const c = blackCenter(note);
        return [{ x0: c - half, x1: c + half, y0: 0, y1: g.blackLength }];
    }
    const left = Math.floor(note / 12) * 7 + WHITE_LEFT[note % 12];
    const right = left + 1;
    const upper0 = note > LOWEST_KEY && isBlackKey(note - 1) ? blackCenter(note - 1) + half : left;
    const upper1 = note < HIGHEST_KEY && isBlackKey(note + 1) ? blackCenter(note + 1) - half : right;
    return [
        { x0: upper0, x1: upper1, y0: 0, y1: g.blackLength },
        { x0: left, x1: right, y0: g.blackLength, y1: 1 },
    ];
}

export interface KeyPoint { x: number; y: number }

/** Closed outline of a key, walking the edge in order. Same units as keyRects. */
export function keyOutline(note: number, g: KeyGeometry = IMAGE_KEY_GEOMETRY): KeyPoint[] {
    const rects = keyRects(note, g);
    if (rects.length === 1) {
        const r = rects[0];
        return [{ x: r.x0, y: r.y0 }, { x: r.x1, y: r.y0 }, { x: r.x1, y: r.y1 }, { x: r.x0, y: r.y1 }];
    }
    const [u, l] = rects;
    return [
        { x: u.x0, y: 0 }, { x: u.x1, y: 0 }, { x: u.x1, y: u.y1 }, { x: l.x1, y: u.y1 },
        { x: l.x1, y: l.y1 }, { x: l.x0, y: l.y1 }, { x: l.x0, y: l.y0 }, { x: u.x0, y: l.y0 },
    ];
}
