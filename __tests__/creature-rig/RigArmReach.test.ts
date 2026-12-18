import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { armedRig, HUMANOID_RIG } from "../../assets-src/creatures/rig/humanoid"
import { aimWeapon, matrixAngle, reachArm } from "../../assets-src/creatures/rig/bowHold"
import { apply, solveSkeleton } from "../../scripts/creature-rig/skeleton"
import type { Point, Pose, RigView } from "../../scripts/creature-rig/types"

// The two-bone reach and the weapon aim shared by the archers (GRI-61, GRI-75) and by the two-handed
// sword of Arthas (GRI-90): `rig/bowHold.ts` is the one copy of that math.

const rig = armedRig(HUMANOID_RIG)
const views: RigView[] = ["front", "back", "side"]
const jointAt = (pose: Pose, view: RigView, bone: string) => apply(solveSkeleton(rig, pose, view).get(bone)!, { x: 0, y: 0 })
const lean: Pose = { bones: { torso: { rot: -8, y: 0.5 } }, views: { side: { pelvis: { x: 1.5 } } } }

describe("shared arm reach (rig/bowHold.ts)", () => {
    it("lands either hand on a target within the arm's length, whatever the body does", () => {
        for (const view of views) {
            for (const [side, hand, target] of [["L", "handL", { x: 26, y: 36 }], ["R", "handR", { x: 37, y: 33 }]] as const) {
                const pose = reachArm(rig, lean, view, side, target as Point)
                const at = jointAt(pose, view, hand)
                expect(at.x, `${view} ${hand}`).toBeCloseTo(target.x, 6)
                expect(at.y, `${view} ${hand}`).toBeCloseTo(target.y, 6)
            }
        }
    })

    it("stretches toward a target out of reach without breaking the arm", () => {
        const view: RigView = "front"
        const far = { x: 60, y: 10 }
        const pose = reachArm(rig, {}, view, "L", far)
        const shoulder = jointAt(pose, view, "upperArmL")
        const hand = jointAt(pose, view, "handL")
        const toHand = Math.hypot(hand.x - shoulder.x, hand.y - shoulder.y)
        const toTarget = Math.hypot(far.x - shoulder.x, far.y - shoulder.y)
        expect(Number.isFinite(hand.x) && Number.isFinite(hand.y)).toBe(true)
        expect(toHand).toBeLessThan(toTarget)
        // The hand points straight at the target.
        expect(Math.atan2(hand.y - shoulder.y, hand.x - shoulder.x)).toBeCloseTo(Math.atan2(far.y - shoulder.y, far.x - shoulder.x), 3)
    })

    it("turns the weapon to a world angle whatever the arm does", () => {
        for (const view of views) {
            for (const angle of [-40, 0, 90, 150, 200]) {
                const pose = aimWeapon(rig, reachArm(rig, lean, view, "L", { x: 25, y: 34 }), view, "weapon", "handL", angle)
                const world = matrixAngle(solveSkeleton(rig, pose, view).get("weapon")!)
                const delta = ((((world - angle) % 360) + 540) % 360) - 180
                expect(Math.abs(delta), `${view} ${angle}`).toBeLessThan(1e-6)
            }
        }
    })

    it("is the module the archers and Arthas build their poses with, with no second copy of the math", () => {
        for (const skin of ["reno/reno", "robilton/robilton", "arthas/arthas"]) {
            const source = readFileSync(join(process.cwd(), `assets-src/creatures/${skin}.skin.ts`), "utf8")
            expect(source, skin).toContain('from "../rig/bowHold.ts"')
            // A thin local wrapper over the shared reach is fine; the two-bone math itself is not.
            expect(source, skin).not.toMatch(/Math\.acos|function setRotation\(|function setBoneRotation\(/)
        }
    })
})
