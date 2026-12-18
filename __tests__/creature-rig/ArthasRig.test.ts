import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { HUMANOID_FEET } from "../../assets-src/creatures/rig/humanoid"
import { ARTHAS_POSES, ARTHAS_RIG, ARTHAS_SKIN, ARTHAS_SWORD, arthasSwordPoint } from "../../assets-src/creatures/arthas/arthas.skin"
import { CREATURE_RIGS } from "../../scripts/creature-rig/creatures"
import { RIG_DIRECTIONS } from "../../scripts/creature-rig/clips"
import { extractSvgContent } from "../../scripts/creature-rig/compose"
import { createPartBoundsCache, partRestBounds } from "../../scripts/creature-rig/render"
import { apply, rootContact, solveSkeleton } from "../../scripts/creature-rig/skeleton"
import type { Point, Pose, RigView } from "../../scripts/creature-rig/types"

// GRI-90: Arthas wields Frostmourne, a large two-handed runeblade, with both hands on its grip in every
// action and direction; it never crosses the feet line, and the frost trails of the strikes follow
// the point of the blade.

const views: RigView[] = ["front", "back", "side"]
const entry = CREATURE_RIGS.find((rig) => rig.name === "arthas")!
const defs = ARTHAS_SKIN.sources.map((source) => extractSvgContent(readFileSync(join(process.cwd(), "assets-src/creatures/arthas", source), "utf8"))).join("\n")
const posesOf = (action: string) => [...new Set(ARTHAS_SKIN.clips.find((clip) => clip.action === action)!.frames.map((frame) => frame.pose))]
const playedPoses = [...new Set(ARTHAS_SKIN.clips.flatMap((clip) => clip.frames.map((frame) => frame.pose)))]
const jointAt = (pose: Pose, view: RigView, bone: string) => apply(solveSkeleton(ARTHAS_RIG, pose, view).get(bone)!, { x: 0, y: 0 })
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

function distanceToSegment(point: Point, a: Point, b: Point): number {
    const dx = b.x - a.x
    const dy = b.y - a.y
    const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / (dx * dx + dy * dy)))
    return distance(point, { x: a.x + t * dx, y: a.y + t * dy })
}

describe("Arthas rig: Frostmourne (GRI-90)", () => {
    it("is a two-handed greatsword: the blade alone outreaches the whole arm, and the grip fits both hands", () => {
        const joints = ARTHAS_RIG.joints.front
        const arm = distance(joints.upperArmL, joints.lowerArmL) + distance(joints.lowerArmL, joints.handL)
        const blade = ARTHAS_SWORD.point.y - ARTHAS_SWORD.bladeBase.y
        expect(blade).toBeGreaterThan(2 * arm)
        // Both gauntlets fit on the grip, one after the other.
        expect(ARTHAS_SWORD.grip.to - ARTHAS_SWORD.grip.from).toBeGreaterThanOrEqual(4 * ARTHAS_SWORD.handRadius)
        expect(ARTHAS_SWORD.offHand.y).toBeGreaterThan(ARTHAS_SWORD.grip.from)
        expect(ARTHAS_SWORD.offHand.y).toBeLessThan(0)
    })

    it("the drawn sword is as long as its declared geometry: much longer than the forearm and wider than the arm", async () => {
        const cache = createPartBoundsCache()
        const joints = ARTHAS_RIG.joints.front
        const forearm = distance(joints.lowerArmL, joints.handL)
        const art = await partRestBounds(ARTHAS_RIG, defs, "f-sword", 2, cache)
        expect(art.maxY - art.minY).toBeGreaterThanOrEqual(ARTHAS_SWORD.point.y - ARTHAS_SWORD.pommel.y - 1)
        expect(art.maxY - art.minY).toBeGreaterThan(5 * forearm)
        expect(art.maxX - art.minX).toBeGreaterThan(2 * ARTHAS_SWORD.handRadius * 2)
    })

    it("holds the grip with both hands in every played pose and view", () => {
        for (const poseName of [...playedPoses, ARTHAS_SKIN.portrait!.pose!]) {
            const pose = ARTHAS_POSES[poseName]
            for (const view of views) {
                const from = arthasSwordPoint(pose, view, { x: 0, y: ARTHAS_SWORD.grip.from })
                const to = arthasSwordPoint(pose, view, { x: 0, y: ARTHAS_SWORD.grip.to })
                for (const hand of ["handL", "handR"]) {
                    expect(distanceToSegment(jointAt(pose, view, hand), from, to), `${poseName} ${view} ${hand}`).toBeLessThanOrEqual(ARTHAS_SWORD.handRadius)
                }
                // The second hand holds it toward the pommel, past the main hand.
                const main = distance(jointAt(pose, view, "handL"), arthasSwordPoint(pose, view, ARTHAS_SWORD.pommel))
                const second = distance(jointAt(pose, view, "handR"), arthasSwordPoint(pose, view, ARTHAS_SWORD.pommel))
                expect(second, `${poseName} ${view}`).toBeLessThan(main)
            }
        }
    })

    it("keeps the ground contact on the feet pivot and the sword above the feet line, in every pose and direction", () => {
        for (const poseName of playedPoses) {
            const pose = ARTHAS_POSES[poseName]
            for (const direction of RIG_DIRECTIONS) {
                const contact = rootContact(ARTHAS_RIG, pose, direction)
                expect(contact.x, `${poseName} ${direction}`).toBeCloseTo(HUMANOID_FEET.x, 6)
                expect(contact.y, `${poseName} ${direction}`).toBeCloseTo(HUMANOID_FEET.y, 6)
            }
            for (const view of views) {
                for (const point of ARTHAS_SWORD.outline) {
                    // One more pixel for the contour.
                    expect(arthasSwordPoint(pose, view, point).y + 1, `${poseName} ${view}`).toBeLessThanOrEqual(HUMANOID_FEET.y)
                }
            }
        }
    })

    it("keeps Frostmourne inside the 64x64 frame while idle and walking (no drawing margin there)", () => {
        for (const action of ["idle", "walking"] as const) {
            expect(entry.drawMargins?.[action] ?? 0).toBe(0)
            for (const poseName of posesOf(action)) {
                for (const view of views) {
                    for (const point of ARTHAS_SWORD.outline) {
                        const at = arthasSwordPoint(ARTHAS_POSES[poseName], view, point)
                        for (const coordinate of [at.x, at.y]) {
                            expect(coordinate, `${poseName} ${view}`).toBeGreaterThanOrEqual(1)
                            expect(coordinate, `${poseName} ${view}`).toBeLessThanOrEqual(ARTHAS_RIG.frameSize - 1)
                        }
                    }
                }
            }
        }
    })

    it("may paint past the frame in both strikes and while casting, as the owner decided (D2)", () => {
        for (const action of ["attacking1", "attacking2", "casting"] as const) expect(entry.drawMargins?.[action]).toBeGreaterThan(0)
        // Raised in the casting loop, the blade really leaves the frame in some view.
        const leaves = posesOf("casting").some((poseName) => views.some((view) => arthasSwordPoint(ARTHAS_POSES[poseName], view, ARTHAS_SWORD.point).y < 0))
        expect(leaves).toBe(true)
    })

    it("each strike's frost trail starts where the point was on the last anticipation frame, reaches it on the impact frame and never outgrows the swing", async () => {
        const cache = createPartBoundsCache()
        const fx = readFileSync(join(process.cwd(), "assets-src/creatures/arthas/parts/fx.svg"), "utf8")
        for (const action of ["attacking1", "attacking2"] as const) {
            const frames = ARTHAS_SKIN.clips.find((clip) => clip.action === action)!.frames
            const impactIndex = frames.findIndex((frame) => frame.impact)
            const hit = frames[impactIndex].pose
            const anticipation = ARTHAS_POSES[frames[impactIndex - 1].pose]
            const pose = ARTHAS_POSES[hit]
            const effect = Object.entries(pose.effects ?? {}).find(([name, value]) => (name === "sweep" || name === "cleave") && value === 1)![0]
            for (const view of views) {
                const trail = await partRestBounds(ARTHAS_RIG, defs, `${view[0]}-${effect}`, 2, cache)
                const tip = arthasSwordPoint(pose, view, ARTHAS_SWORD.point)
                const hand = jointAt(pose, view, "handL")
                const before = arthasSwordPoint(anticipation, view, ARTHAS_SWORD.point)
                const reach = Math.max(distance(hand, tip), distance(hand, before))
                const label = `${action} ${view}`
                // The bright edge and the ice shard at the end of the trail.
                const slack = 4
                // The trail's first point is where the point of the blade was on the frame before the impact.
                const start = fx.match(new RegExp(`<g id="${view[0]}-${effect}"><path d="M(-?[\\d.]+) (-?[\\d.]+)`))!
                expect(distance({ x: Number(start[1]), y: Number(start[2]) }, before), `${label} trail start`).toBeLessThanOrEqual(1)
                expect(tip.x, label).toBeGreaterThanOrEqual(trail.minX - slack)
                expect(tip.x, label).toBeLessThanOrEqual(trail.maxX + slack)
                expect(tip.y, label).toBeGreaterThanOrEqual(trail.minY - slack)
                expect(tip.y, label).toBeLessThanOrEqual(trail.maxY + slack)
                for (const corner of [trail.minX - hand.x, trail.maxX - hand.x]) expect(Math.abs(corner), label).toBeLessThanOrEqual(reach + slack)
                for (const corner of [trail.minY - hand.y, trail.maxY - hand.y]) expect(Math.abs(corner), label).toBeLessThanOrEqual(reach + slack)
                expect(trail.maxY, label).toBeLessThanOrEqual(HUMANOID_FEET.y)
            }
        }
    })

    it("raises the blade behind the head when seen from the front, with the hands over it", () => {
        const front = ARTHAS_SKIN.drawOrder.front
        expect(front.indexOf("f-sword")).toBeLessThan(front.indexOf("f-head"))
        expect(front.indexOf("f-hand-l")).toBeGreaterThan(front.indexOf("f-head"))
        expect(front.indexOf("f-hand-r")).toBeGreaterThan(front.indexOf("f-head"))
    })
})
