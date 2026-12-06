import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { QuadBatch, type QuadVert } from "../src/shared/QuadBatch";

test("moveQuadsUnder paints later quads beneath earlier ones", () => {
    const renderer = { capabilities: { getMaxAnisotropy: () => 1 } } as unknown as THREE.WebGLRenderer;
    const batch = new QuadBatch(8, new THREE.Texture(), renderer);
    const add = (id: number) => {
        const v: QuadVert = { position: new THREE.Vector3(id, 0, 0), color: { r: 1, g: 1, b: 1, a: 1 }, uv: new THREE.Vector2() };
        batch.addQuad([v, v, v, v]);
    };
    [0, 1, 2, 3, 4].forEach(add);
    batch.moveQuadsUnder(3, 1);
    const x = batch.geometry.attributes.position;
    assert.deepEqual([0, 1, 2, 3, 4].map(q => x.getX(q * 4)), [0, 3, 4, 1, 2]);
});
