import { describe, expect, it } from "vitest"
import { MAXIMUS_CLIPS, MAXIMUS_POSES, MAXIMUS_RIG, MAXIMUS_SKIN } from "../../assets-src/creatures/maximus/maximus.skin"
import { portraitPoseName, posedJoint } from "../../scripts/creature-rig/portrait"
import type { RigView } from "../../scripts/creature-rig/types"

// GRI-48: Maximus's soles never leave the ground line, and his portrait is the first idle pose.

const views: readonly RigView[] = ["front", "back", "side"]
const restPose = MAXIMUS_CLIPS.find((clip) => clip.action === "idle")!.frames[0].pose
const attackPoses = [...new Set(MAXIMUS_CLIPS.filter((clip) => clip.action.startsWith("attacking")).flatMap((clip) => clip.frames.map((frame) => frame.pose)))]

describe("Maximus rig", () => {
    it.each(views)("keeps both feet at or above their resting height in every attack pose (%s view)", (view) => {
        for (const foot of ["footL", "footR"]) {
            const rest = posedJoint(MAXIMUS_RIG, MAXIMUS_POSES[restPose], view, foot).y
            for (const pose of attackPoses) {
                expect(posedJoint(MAXIMUS_RIG, MAXIMUS_POSES[pose], view, foot).y, `${pose} ${foot}`).toBeLessThanOrEqual(rest + 1e-6)
            }
        }
    })

    it("exports the portrait from the first idle pose", () => {
        expect(MAXIMUS_SKIN.portrait?.pose).toBeUndefined()
        expect(portraitPoseName(MAXIMUS_SKIN, MAXIMUS_POSES)).toBe(restPose)
    })
})

it('distinguishes shield strike, brace and advance gestures in every direction',()=>{
    for(const view of views){
        const gestures=[0,3,6].map(i=>JSON.stringify(posedJoint(MAXIMUS_RIG,MAXIMUS_POSES[`cast_${i}`],view,'handR')))
        expect(new Set(gestures).size).toBe(3)
    }
})
