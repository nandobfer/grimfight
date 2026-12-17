import { describe, expect, it } from "vitest"
import { CHICHI_CLIPS, CHICHI_KICK, CHICHI_POSES } from "../../assets-src/creatures/chichi/chichi.skin"
import type { Pose } from "../../scripts/creature-rig/types"

// GRI-65 (plan v2): Chichi fights with a kung fu punch and a side kick. The punch keeps both soles
// flat on the ground; the kick plants only the standing foot, so the kicking sole turns to the target.

const sideRotation = (pose: Pose, bone: string) => (pose.bones?.[bone]?.rot ?? 0) + (pose.views?.side?.[bone]?.rot ?? 0)

/** The foot of `side` is turned back by its whole leg's rotation: flat on the ground in the side view. */
function planted(pose: Pose, side: "L" | "R"): boolean {
    const leg = sideRotation(pose, `thigh${side}`) + sideRotation(pose, `shin${side}`)
    return Math.abs(sideRotation(pose, `foot${side}`) + leg) < 1e-9
}

const attackPoses = Object.keys(CHICHI_POSES).filter((name) => name.startsWith("atk"))
const kickPoses: readonly string[] = CHICHI_KICK.poses

describe("Chichi's strike poses", () => {
    it("the kick poses are the ones the second attack plays, and the impact is the kick", () => {
        const attack2 = CHICHI_CLIPS.find((clip) => clip.action === "attacking2")!
        const played = attack2.frames.map((frame) => frame.pose)
        for (const name of kickPoses) expect(played).toContain(name)
        const impact = attack2.frames.find((frame) => frame.impact)!.pose
        expect(kickPoses).toContain(impact)
        expect(CHICHI_POSES[impact].effects?.kick).toBeGreaterThan(0)
    })

    it("while kicking, only the standing foot is planted; the kicking foot keeps its own angle", () => {
        for (const name of kickPoses) {
            const pose = CHICHI_POSES[name]
            expect(planted(pose, CHICHI_KICK.support), `${name} standing foot`).toBe(true)
            expect(planted(pose, CHICHI_KICK.kicking), `${name} kicking foot`).toBe(false)
        }
    })

    it("every other strike pose keeps both soles flat on the ground", () => {
        const others = attackPoses.filter((name) => !kickPoses.includes(name))
        expect(others.length).toBeGreaterThan(0)
        for (const name of others) {
            expect(planted(CHICHI_POSES[name], "L"), `${name} L`).toBe(true)
            expect(planted(CHICHI_POSES[name], "R"), `${name} R`).toBe(true)
        }
    })

    it("the punch lands on the fist and no strike uses the old palm burst", () => {
        const attack1 = CHICHI_CLIPS.find((clip) => clip.action === "attacking1")!
        const impact = attack1.frames.find((frame) => frame.impact)!.pose
        expect(CHICHI_POSES[impact].effects?.fist).toBeGreaterThan(0)
        for (const name of attackPoses) expect(CHICHI_POSES[name].effects?.palm, name).toBeUndefined()
    })
})
