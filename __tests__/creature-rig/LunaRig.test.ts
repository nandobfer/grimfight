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
            const start = path.samples[0],
                last = path.samples.at(-1)!
            same(start, path.points[0])
            same(last, path.points.at(-1)!)
            expect((last.y - start.y) * (hand === "handL" ? 1 : -1)).toBeGreaterThan(8)
            const dx = last.x - start.x,
                dy = last.y - start.y
            const deviation = path.samples.map((p) => Math.abs((p.x - start.x) * dy - (p.y - start.y) * dx) / Math.hypot(dx, dy))
            expect(Math.max(...deviation)).toBeGreaterThan(2)
            expect(path.fading).toBe(end === 5)
            path.points.forEach((p, i) =>
                same(p, apply(solveSkeleton(rig, poses[clip.frames[3 + i].pose], view).get(hand)!, { x: 0, y: -length })),
            )
        }
    }
})

it.each(views)("the torso drives each cut and both blades open together in %s", (view) => {
    const { rig, poses, skin } = lunarRig("luna_warrior")
    const paths = trails(poses).filter((p) => p.view === view)
    const bones = (id: string) => solveSkeleton(rig, poses[id], view)
    for (const clip of skin.clips.filter((c) => c.action.startsWith("attacking"))) {
        expect(clip.frames.findIndex((f) => f.impact)).toBe(4)
        const chest = (i: number) => bones(clip.frames[i].pose).get("chest")!
        expect(chest(3)[1] * chest(4)[1]).toBeLessThan(0)
        for (const h of ["L", "R"]) {
            const wrist = (pose: string) => apply(bones(pose).get("hand" + h)!, { x: 0, y: 0 })
            const a = wrist(clip.frames.at(-1)!.pose),
                b = wrist("idle0")
            expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(12)
        }
    }
    const length = { front: 15, side: 13.5, back: 14.1 }[view]
    for (const h of ["L", "R"]) {
        const tip = (i: number) => apply(bones("casting" + i).get("hand" + h)!, { x: 0, y: -length })
        expect((tip(2).x - tip(0).x) * (h === "L" ? -1 : 1)).toBeGreaterThan(12)
        for (const i of [1, 2, 3]) {
            const path = paths.find((p) => p.pose === "casting" + i && p.hand === h)!
            expect(poses[path.pose].effects![path.id]).toBe(1)
            same(path.samples[0], tip(0))
            same(path.samples.at(-1)!, tip(i))
            expect(path.fading).toBe(i === 3)
        }
    }
    expect(paths.some((p) => p.pose === "casting4" || p.pose === "attacking16" || p.pose === "idle0")).toBe(false)
})
