import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IMAGE_KEY_GEOMETRY, MEASURED_KEY_GEOMETRY, isBlackKey, keyRects } from '../src/shared/KeyShapes';

const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} vs ${b}`);

test('black keys are the five sharps and flats of each octave', () => {
    const blacks = [...Array(12).keys()].filter(isBlackKey);
    assert.deepEqual(blacks, [1, 3, 6, 8, 10]);
});

test('a black key is one rectangle of the black width and length', () => {
    const [r, ...rest] = keyRects(61);
    assert.equal(rest.length, 0);
    near(r.x1 - r.x0, IMAGE_KEY_GEOMETRY.blackWidth);
    assert.equal(r.y0, 0);
    assert.equal(r.y1, IMAGE_KEY_GEOMETRY.blackLength);
});

test('a white key is full width at the front and notched only on the sides that have a black neighbor', () => {
    // C has a black neighbor on the right only, E has one on the left only, D on both, B on the left.
    const upper = (n: number) => keyRects(n)[0];
    const left = (n: number) => Math.floor(n / 12) * 7 + { 0: 0, 2: 1, 4: 2, 5: 3, 7: 4, 9: 5, 11: 6 }[n % 12]!;
    assert.equal(upper(60).x0, left(60));
    assert.ok(upper(60).x1 < left(60) + 1);
    assert.ok(upper(62).x0 > left(62) && upper(62).x1 < left(62) + 1);
    assert.ok(upper(64).x0 > left(64));
    assert.equal(upper(64).x1, left(64) + 1);
    assert.equal(upper(65).x0, left(65));
    for (const n of [60, 62, 64, 65, 67, 69, 71]) {
        const [top, front] = keyRects(n);
        assert.equal(front.x1 - front.x0, 1);
        assert.equal(front.y0, IMAGE_KEY_GEOMETRY.blackLength);
        assert.equal(front.y1, 1);
        assert.equal(top.y0, 0);
    }
});

test('no black key overlaps the upper part of a neighboring white key', () => {
    for (let n = 21; n < 108; n++) {
        const a = keyRects(n)[0];
        const b = keyRects(n + 1)[0];
        assert.ok(a.x1 <= b.x0 + 1e-9 || b.x1 <= a.x0 + 1e-9 || isBlackKey(n) === isBlackKey(n + 1), `notes ${n} and ${n + 1}`);
        if (isBlackKey(n) !== isBlackKey(n + 1)) {
            const [lo, hi] = a.x0 < b.x0 ? [a, b] : [b, a];
            assert.ok(lo.x1 <= hi.x0 + 1e-9, `notes ${n} and ${n + 1} overlap`);
        }
    }
});

test('a geometry changes black key size and where the white key steps in', () => {
    const [black] = keyRects(61, MEASURED_KEY_GEOMETRY);
    near(black.x1 - black.x0, 0.75);
    assert.equal(black.y1, 0.5);
    const [upper, front] = keyRects(60, MEASURED_KEY_GEOMETRY);
    assert.equal(upper.y1, 0.5);
    assert.equal(front.y0, 0.5);
});

test('the lowest and highest white keys are not notched for black keys that do not exist', () => {
    // A0 has no G#0 and C8 has no C#8.
    const [a0] = keyRects(21);
    assert.equal(a0.x0, 7 + 5);
    const [c8] = keyRects(108);
    assert.equal(c8.x1, 9 * 7 + 1);
});

test('outlines are closed loops with only axis-aligned edges', async () => {
    const { keyOutline } = await import('../src/shared/KeyShapes');
    for (let n = 21; n <= 108; n++) {
        const pts = keyOutline(n);
        assert.ok(pts.length === 4 || pts.length === 8, `note ${n}`);
        for (let i = 0; i < pts.length; i++) {
            const a = pts[i], b = pts[(i + 1) % pts.length];
            assert.ok(a.x === b.x || a.y === b.y, `note ${n} edge ${i}`);
        }
    }
});
