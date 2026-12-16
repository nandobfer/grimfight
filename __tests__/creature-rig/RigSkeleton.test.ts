import { describe, expect, it } from "vitest"
import { apply, mirrorPoint, rootContact, solveSkeleton, viewForDirection } from "../../scripts/creature-rig/skeleton"
import { composeFrameSvg } from "../../scripts/creature-rig/compose"
import type { RigDef, SkinDef } from "../../scripts/creature-rig/types"

const joints = {
    root: { x: 32, y: 56 },
    arm: { x: 20, y: 30 },
    hand: { x: 20, y: 40 },
}

const rig: RigDef = {
    name: "test",
    frameSize: 64,
    bones: [{ name: "root" }, { name: "arm", parent: "root" }, { name: "hand", parent: "arm" }],
    joints: { front: joints, back: joints, side: joints },
    rootBone: "root",
}

const closeTo = (point: { x: number; y: number }, expected: { x: number; y: number }) => {
    expect(point.x).toBeCloseTo(expected.x, 6)
    expect(point.y).toBeCloseTo(expected.y, 6)
}

describe("rig skeleton", () => {
    it("keeps every joint in place in the rest pose", () => {
        const world = solveSkeleton(rig, {}, "front")
        for (const [bone, joint] of Object.entries(joints)) closeTo(apply(world.get(bone)!, { x: 0, y: 0 }), joint)
    })

    it("moves a child around its parent's joint when the parent rotates", () => {
        const length = joints.hand.y - joints.arm.y
        const world = solveSkeleton(rig, { bones: { arm: { rot: 90 } } }, "front")

        closeTo(apply(world.get("arm")!, { x: 0, y: 0 }), joints.arm)
        // A quarter turn clockwise (y down) swings the hanging hand to screen-left.
        closeTo(apply(world.get("hand")!, { x: 0, y: 0 }), { x: joints.arm.x - length, y: joints.arm.y })
    })

    it("adds per-view changes over the shared pose", () => {
        const pose = { bones: { arm: { rot: 45 } }, views: { side: { arm: { rot: 45 } } } }
        const front = apply(solveSkeleton(rig, pose, "front").get("hand")!, { x: 0, y: 0 })
        const side = apply(solveSkeleton(rig, pose, "side").get("hand")!, { x: 0, y: 0 })

        expect(front).not.toEqual(side)
        closeTo(side, apply(solveSkeleton(rig, { bones: { arm: { rot: 90 } } }, "front").get("hand")!, { x: 0, y: 0 }))
    })

    it("rejects poses on unknown bones", () => {
        expect(() => solveSkeleton(rig, { bones: { tail: { rot: 10 } } }, "front")).toThrow(/unknown bone/)
    })

    it("renders right as the mirror of left and keeps the ground contact on the frame center", () => {
        expect(viewForDirection("right")).toEqual({ view: "side", mirrored: true })
        expect(viewForDirection("left")).toEqual({ view: "side", mirrored: false })
        expect(viewForDirection("up").view).toBe("back")
        expect(viewForDirection("down").view).toBe("front")

        closeTo(mirrorPoint({ x: 10, y: 5 }, rig.frameSize), { x: rig.frameSize - 10, y: 5 })
        const left = rootContact(rig, { bones: { arm: { rot: 30 } } }, "left")
        const right = rootContact(rig, { bones: { arm: { rot: 30 } } }, "right")
        closeTo(right, mirrorPoint(left, rig.frameSize))
        closeTo(right, joints.root)
    })

    it("draws parts in the order of each view", () => {
        const skin: SkinDef = {
            name: "test",
            sources: [],
            parts: [
                { id: "front-a", bone: "arm", view: "front", layer: "body" },
                { id: "front-b", bone: "root", view: "front", layer: "fx", effect: "glow" },
                { id: "back-a", bone: "arm", view: "back", layer: "body" },
                { id: "back-b", bone: "root", view: "back", layer: "body" },
            ],
            drawOrder: { front: ["front-a", "front-b"], back: ["back-b", "back-a"], side: [] },
            outline: { color: "#000000", alphaThreshold: 128 },
            palette: {},
            clips: [],
        }
        const uses = (svg: string) => [...svg.matchAll(/<use href="#([^"]+)"/g)].map((match) => match[1])

        expect(uses(composeFrameSvg(rig, skin, "", { effects: { glow: 1 } }, "front", { renderSize: 64, layers: "all" }))).toEqual(["front-a", "front-b"])
        expect(uses(composeFrameSvg(rig, skin, "", {}, "back", { renderSize: 64, layers: "all" }))).toEqual(["back-b", "back-a"])
        // Effect parts stay hidden at zero intensity and never join the silhouette layer.
        expect(uses(composeFrameSvg(rig, skin, "", {}, "front", { renderSize: 64, layers: "all" }))).toEqual(["front-a"])
        expect(uses(composeFrameSvg(rig, skin, "", { effects: { glow: 1 } }, "front", { renderSize: 64, layers: "body" }))).toEqual(["front-a"])
    })
})
