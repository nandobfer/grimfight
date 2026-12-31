import { HUMANOID_RIG as rig } from "../rig/humanoid.ts"
import { HUMANOID_POSES } from "../rig/poses.ts"
import { HELYNA_CLIPS } from "../helyna/helyna.skin.ts"
import type { SkinDef, Pose, PartDef, RigView } from "../../../scripts/creature-rig/types.ts"
import { apply, partMatrix, solveSkeleton } from "../../../scripts/creature-rig/skeleton.ts"
import { pieces as luna } from "./parts.ts"
import { pieces as luna_warrior } from "../luna_warrior/parts.ts"
import { pieces as luna_huntress } from "../luna_huntress/parts.ts"

const bodies = { luna, luna_huntress, luna_warrior }
export function lunarRig(name: keyof typeof bodies) {
    const parts: PartDef[] = bodies[name].map(([id, bone, view, effect]) => ({
        id,
        bone,
        view,
        layer: bone === "shadow" ? "shadow" : "body",
        effect: effect || undefined,
    }))
    const order = (v: string) => parts.filter((p) => p.view === v).map((p) => p.id)
    const skin: SkinDef = {
        name,
        parts,
        sources: ["parts.svg"],
        drawOrder: { front: order("front"), back: order("back"), side: order("side") },
        outline: { color: "#161939", alphaThreshold: 145 },
        palette: { silver: "#dcfaff" },
        clips: HELYNA_CLIPS,
        ...(name === "luna" ? { portrait: { crop: { x: 14, y: 6, size: 36 } } } : {}),
    }
    const poses: Record<string, Pose> = {}
    for (const clip of skin.clips)
        for (const [i, { pose }] of clip.frames.entries()) {
            const walking = clip.action === "walking",
                passive = walking || clip.action === "idle"
            const a = passive ? 0 : Math.sin((i * Math.PI) / (clip.frames.length - 1))
            const warrior = name === "luna_warrior",
                bow = name === "luna_huntress"
            const draw = bow && /charge|prep|windup/.test(pose)
            const swing =
                clip.action === "casting"
                    ? [0, 30, 65, 90, -55, -25, 0][i]
                    : /strike|release/.test(pose)
                      ? -85
                      : /follow/.test(pose)
                        ? -100
                        : 55 * a
            const base = passive ? HUMANOID_POSES[pose] : {}
            const left = warrior && clip.action !== "attacking2" ? swing : bow ? 0 : -32 * a
            poses[pose] = {
                bones: {
                    ...base.bones,
                    handL: { rot: left, y: -6 * a },
                    handR: { rot: warrior && clip.action !== "attacking1" ? -swing : 0, x: draw ? -7 : 0, y: -6 * a },
                    torso: { y: warrior ? 1 + a : -a, rot: walking ? 0 : -3 * a },
                },
                views: { side: { lowerArmL: { rot: 52 }, handL: { rot: left - 52, x: -3, y: -6 * a } } },
                effects: { loose: draw ? 0 : 1, draw: draw ? 1 : 0 },
            }
        }
    if (name === "luna_warrior") {
        for (const { id, view, pose } of trails(poses)) {
            parts.push({ id, view, bone: "root", layer: "fx", effect: id })
            poses[pose].effects = { ...poses[pose].effects, [id]: 1 }
        }
        skin.drawOrder = { front: order("front"), side: order("side"), back: order("back") }
        skin.sources = ["parts.svg", "trails.svg"]
    }
    return { rig, skin, poses }
}

// Top point of the crescent in each weapon group, before posing.
const tips = { front: [16.5, 47.5], back: [16.5, 47.5], side: [26, 38] }
export function trails(poses: Record<string, Pose>) {
    const paths = []
    for (const clip of HELYNA_CLIPS) {
        const hit = clip.frames.findIndex((f) => f.impact)
        if (hit < 1) continue
        const left = clip.action === "attacking1",
            hand = left ? "handL" : "handR"
        for (const view of Object.keys(tips) as RigView[]) {
            const tip = (pose: string) =>
                apply(partMatrix(rig, solveSkeleton(rig, poses[pose], view), view, hand), { x: tips[view][left ? 0 : 1], y: 28.5 })
            const start = tip(clip.frames[hit - 1].pose)
            for (let i = hit; i <= hit + 1; i++) {
                const pose = clip.frames[i].pose,
                    id = `trail-${view}-${pose}`
                const points = [start, ...clip.frames.slice(hit, i + 1).map((f) => tip(f.pose))]
                paths.push({ id, view, pose, points })
            }
        }
    }
    return paths
}
export function trailSvg(poses: Record<string, Pose>) {
    return (
        '<svg xmlns="http://www.w3.org/2000/svg">\n' +
        trails(poses)
            .map(
                ({ id, points }) =>
                    `<g id="${id}"><polyline points="${points.map((p) => `${p.x},${p.y}`).join(" ")}" fill="none" stroke="#98eaff" stroke-width="2" stroke-linejoin="round" opacity=".7"/></g>`,
            )
            .join("\n") +
        "\n</svg>\n"
    )
}
