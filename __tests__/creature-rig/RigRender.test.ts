import { describe, expect, it } from "vitest"
import { createPartBoundsCache, partRestBounds, renderRigFrame, transformedBounds } from "../../scripts/creature-rig/render"
import { multiply, rotate, translate } from "../../scripts/creature-rig/skeleton"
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
    `<g id="anchor"><rect x="28" y="40" width="8" height="8" fill="#2e1065" /></g>`,
    `<g id="far"><rect x="-400" y="20" width="10" height="10" fill="#fde68a" /></g>`,
].join("\n")

function skin(order: string[]): SkinDef {
    return {
        name: "test",
        sources: [],
        parts: [
            { id: "body", bone: "hand", view: "front", layer: "body" },
            { id: "lost", bone: "root", view: "front", layer: "fx" },
            { id: "anchor", bone: "root", view: "front", layer: "body" },
            { id: "far", bone: "root", view: "front", layer: "fx" },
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
        expect(frame.cutParts).toEqual(["lost"])
        // Even without any raster margin the part is reported: the check uses its posed bounds.
        const noMargin = await renderRigFrame(rig, skin(["body", "lost"]), defs, {}, "front", 2, 0)
        expect(noMargin.cutParts).toEqual(["lost"])
    })

    it("reports a part posed beyond the inspection margin while another part stays visible in the frame", async () => {
        // The hand part (x 20..30) moved by -100 px lies entirely in x -80..-70, past the one-frame margin.
        const frame = await renderRigFrame(rig, skin(["anchor", "body"]), defs, { bones: { hand: { x: -100 } } }, "front", 2)

        expect(visible(frame.pixels)).toBe(true)
        expect(frame.cut).toBe(true)
        expect(frame.cutParts).toEqual(["body"])

        const far = await renderRigFrame(rig, skin(["anchor", "body"]), defs, { bones: { hand: { x: -5000, y: 3000 } } }, "front", 2)
        expect(far.cutParts).toEqual(["body"])
    })

    it("exports a rotated part whose art fits even though its rotated box crosses the edge", async () => {
        // A thin diagonal blade from (15,15) to (49,49), turned -45° around (32,32) and raised 16 px,
        // lies flat at y = 16 between x ≈ 8 and 56: a transparent corner of its box reaches y < 0.
        const bladeJoints = { root: { x: 32, y: 56 }, blade: { x: 32, y: 32 } }
        const bladeRig: RigDef = {
            name: "blade",
            frameSize: 64,
            bones: [{ name: "root" }, { name: "blade", parent: "root" }],
            joints: { front: bladeJoints, back: bladeJoints, side: bladeJoints },
            rootBone: "root",
        }
        const bladeSkin: SkinDef = {
            ...skin([]),
            parts: [{ id: "blade", bone: "blade", view: "front", layer: "body" }],
            drawOrder: { front: ["blade"], back: [], side: [] },
        }
        const bladeDefs = `<g id="blade"><path d="M15 15 L49 49" stroke="#e2e8f0" stroke-width="2" /></g>`
        const pose = { bones: { blade: { rot: -45, y: -16 } } }

        const cache = createPartBoundsCache()
        const rest = await partRestBounds(bladeRig, bladeDefs, "blade", 2, cache)
        const box = transformedBounds(rest, multiply(translate(32, 16), multiply(rotate(-45), translate(-32, -32))))
        expect(box.minY).toBeLessThan(0)

        const frame = await renderRigFrame(bladeRig, bladeSkin, bladeDefs, pose, "front", 2, 64, cache)
        expect(frame.cutParts).toEqual([])
        expect(frame.cut).toBe(false)
        expect(visible(frame.pixels)).toBe(true)

        // The same blade raised further does leave the frame and is reported.
        const raised = await renderRigFrame(bladeRig, bladeSkin, bladeDefs, { bones: { blade: { rot: -45, y: -32 } } }, "front", 2, 64, cache)
        expect(raised.cutParts).toEqual(["blade"])
    })

    it("refuses to measure art authored beyond the inspection canvas", async () => {
        await expect(partRestBounds(rig, defs, "far", 2, createPartBoundsCache())).rejects.toThrow(/too far outside the frame/)
    })

    it("measures rest bounds once per part and grows them conservatively under rotation", async () => {
        const cache = createPartBoundsCache()
        const rest = await partRestBounds(rig, defs, "body", 2, cache)
        expect(rest.minX).toBeLessThanOrEqual(20)
        expect(rest.maxX).toBeGreaterThanOrEqual(30)
        expect(await partRestBounds(rig, defs, "body", 2, cache)).toBe(rest)

        const turned = transformedBounds(rest, rotate(45))
        expect(turned.maxX - turned.minX).toBeGreaterThan(rest.maxX - rest.minX)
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
