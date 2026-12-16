import { describe, expect, it } from "vitest"
import { renderRigFrame } from "../../scripts/creature-rig/render"
import { visibleOutsideFrame } from "../../scripts/creature-rig/outline"
import type { RigDef, SkinDef } from "../../scripts/creature-rig/types"

const joints = { root: { x: 32, y: 56 }, hand: { x: 25, y: 25 } }
const rig: RigDef = {
    name: "test",
    frameSize: 64,
    bones: [{ name: "root" }, { name: "hand", parent: "root" }],
    joints: { front: joints, back: joints, side: joints },
    rootBone: "root",
}

const defs = [
    `<g id="body"><rect x="20" y="20" width="10" height="10" fill="#7c3aed" /></g>`,
    `<g id="lost"><rect x="-40" y="20" width="10" height="10" fill="#fde68a" /></g>`,
].join("\n")

function skin(order: string[]): SkinDef {
    return {
        name: "test",
        sources: [],
        parts: [
            { id: "body", bone: "hand", view: "front", layer: "body" },
            { id: "lost", bone: "root", view: "front", layer: "fx" },
        ],
        drawOrder: { front: order, back: [], side: [] },
        outline: { color: "#1e123f", alphaThreshold: 128 },
        palette: {},
        clips: [],
    }
}

const visible = (pixels: Uint8Array) => pixels.some((_, index) => index % 4 === 3 && pixels[index] > 0)

describe("rig frame rendering", () => {
    it("renders art inside the frame with its contour and reports nothing cut", async () => {
        const frame = await renderRigFrame(rig, skin(["body"]), defs, {}, "front", 2)

        expect(frame.pixels).toHaveLength(64 * 64 * 4)
        expect(visible(frame.pixels)).toBe(true)
        expect(frame.cut).toBe(false)
    })

    it("reports a part placed entirely outside the 64x64 frame instead of silently dropping it", async () => {
        const frame = await renderRigFrame(rig, skin(["body", "lost"]), defs, {}, "front", 2)

        expect(frame.cut).toBe(true)
        // Without the margin the part never reaches the raster, which is why the check needs it.
        const unchecked = await renderRigFrame(rig, skin(["body", "lost"]), defs, {}, "front", 2, 0)
        expect(unchecked.cut).toBe(false)
    })

    it("reports a pose that moves a part out of the frame", async () => {
        const frame = await renderRigFrame(rig, skin(["body"]), defs, { bones: { hand: { x: -60 } } }, "front", 2)

        expect(frame.cut).toBe(true)
        expect(visible(frame.pixels)).toBe(false)
    })

    it("looks only outside the frame area of a canvas with margins", () => {
        const margin = 2
        const size = 4 + margin * 2
        const canvas = new Uint8Array(size * size * 4)
        canvas[(margin * size + margin) * 4 + 3] = 255
        expect(visibleOutsideFrame(canvas, 4, margin)).toBe(false)
        canvas[(0 * size + 0) * 4 + 3] = 1
        expect(visibleOutsideFrame(canvas, 4, margin)).toBe(true)
    })
})
