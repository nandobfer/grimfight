import { expect, it } from "vitest"
import { lunarRig, trails } from "../../assets-src/creatures/luna/luna.skin"
import { apply, solveSkeleton } from "../../scripts/creature-rig/skeleton"
import type { Point } from "../../scripts/creature-rig/types"

const views = ["front", "back", "side"] as const
it.each(views)("staff crystal rises with the casting hand in %s", (view) => {
    const { rig, skin, poses } = lunarRig("luna")
    const staff = skin.parts.find((p) => p.id === `${view}-staff`)!
    const height = (pose: string) => {
        const bones = solveSkeleton(rig, poses[pose], view)
        const crystal = apply(bones.get(staff.bone)!, { x: 0, y: -24 })
        const wrist = apply(bones.get("handL")!, { x: 0, y: 0 })
        expect(Math.hypot(crystal.x - wrist.x, crystal.y - wrist.y)).toBeCloseTo(24)
        return crystal.y
    }
    expect(height("casting3")).toBeLessThan(height("idle0"))
})
function same(a: Point, b: Point) {
    expect(a.x).toBeCloseTo(b.x, 6)
    expect(a.y).toBeCloseTo(b.y, 6)
}
for (const name of ["luna", "luna_huntress", "luna_warrior"] as const) {
    it.each(views)(`${name}: sleeves, hands and grips stay in contact in %s`, (view) => {
        const { rig, skin, poses } = lunarRig(name)
        expect(skin.clips.map((c) => [c.frames.length, c.frameRate])).toEqual([
            [4, 6],
            [9, 10],
            [8, 10],
            [6, 10],
            [7, 8],
        ])
        for (const pose of Object.values(poses)) {
            const bones = solveSkeleton(rig, pose, view)
            const point = (bone: string, x = 0, y = 0) => apply(bones.get(bone)!, { x, y })
            for (const h of ["L", "R"]) {
                same(point("pad" + h), point("upper" + h))
                same(point("upper" + h, 0, 8), point("lower" + h))
                same(point("lower" + h, 0, 8), point("hand" + h))
                same(point("hand" + h), point("weapon" + h))
            }
            if (name === "luna_huntress") {
                const bottom = point("weaponL", 6, 18)
                expect(bottom.y).toBeLessThan(56)
                same(bottom, point("string", 0, 18))
                same(point("weaponL", 6, -18), point("string", 0, -18))
                same(point("string", pose.effects!.taut ? 10 : 0), point("handR"))
                if (pose.effects!.nocked) same(point("shaft"), point("handR"))
            }
        }
        if (name === "luna_huntress")
            for (const clip of skin.clips.filter((c) => c.action.startsWith("attacking"))) {
                const release = clip.frames.findIndex((f) => f.impact)
                expect(release).toBe(4)
                expect(poses[clip.frames[release - 1].pose].effects!.taut).toBe(1)
                expect(poses[clip.frames[release].pose].effects!.nocked).toBe(0)
            }
    })
}
it.each(views)("both trails trace the last windup, strike and follow-through in %s", (view) => {
    const { rig, poses, skin } = lunarRig("luna_warrior")
    const length = { front: 15, side: 13.5, back: 14.1 }[view]
    for (const clip of skin.clips.filter((c) => c.action.startsWith("attacking"))) {
        const hand = clip.action === "attacking1" ? "handL" : "handR"
        for (const end of [4, 5]) {
            const path = trails(poses).find((t) => t.view === view && t.pose === clip.frames[end].pose)!
            expect(path.points).toHaveLength(end - 2)
            path.points.forEach((p, i) =>
                same(p, apply(solveSkeleton(rig, poses[clip.frames[3 + i].pose], view).get(hand)!, { x: 0, y: -length })),
            )
        }
    }
})
