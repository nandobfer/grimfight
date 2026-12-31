import type { SkinDef, Pose, PartDef, RigView, RigDef, BonePose, ClipDef, Point } from "../../../scripts/creature-rig/types.ts"
import { apply, solveSkeleton } from "../../../scripts/creature-rig/skeleton.ts"

const views: RigView[] = ["front", "side", "back"]
const grip = { x: 32, y: 35 },
    arm = { x: 32, y: 30 }
const joints = {
    root: { x: 32, y: 56 },
    pelvis: { x: 32, y: 41 },
    chest: { x: 32, y: 40 },
    head: { x: 32, y: 23 },
    hair: { x: 32, y: 17 },
    bootL: { x: 32, y: 44 },
    bootR: { x: 32, y: 44 },
    upperL: arm,
    upperR: arm,
    lowerL: arm,
    lowerR: arm,
    padL: arm,
    padR: arm,
    handL: grip,
    handR: grip,
    weaponL: grip,
    weaponR: grip,
    string: { x: 38, y: 35 },
    shaft: { x: 48, y: 35 },
}
const parents: Record<string, string> = {
    head: "chest",
    hair: "head",
    weaponL: "handL",
    weaponR: "handR",
    string: "weaponL",
    shaft: "handR",
}
const rig: RigDef = {
    name: "lunar",
    frameSize: 64,
    rootBone: "root",
    joints: { front: joints, side: joints, back: joints },
    bones: Object.keys(joints).map((name) => ({ name, parent: name === "root" ? undefined : (parents[name] ?? "root") })),
}
const clips: ClipDef[] = []
function clip(action: ClipDef["action"], frameRate: number, count: number) {
    clips.push({
        action,
        frameRate,
        frames: Array.from({ length: count }, (_, i) => ({ pose: action + i, impact: action.startsWith("attacking") && i === 4 })),
    })
}
clip("idle", 6, 4)
clip("walking", 10, 9)
clip("attacking1", 10, 8)
clip("attacking2", 10, 6)
clip("casting", 8, 7)

// Each piece of the sleeve spans eight source pixels. Its end meets the next pivot.
function sleeve(a: Point, b: Point): BonePose {
    const dx = b.x - a.x,
        dy = b.y - a.y
    return { x: a.x - arm.x, y: a.y - arm.y, rot: (-Math.atan2(dx, dy) * 180) / Math.PI, sy: Math.hypot(dx, dy) / 8 }
}
type Form = "luna" | "luna_warrior" | "luna_huntress"
function poseFor(name: Form, action: ClipDef["action"], i: number, view: RigView) {
    const warrior = name === "luna_warrior",
        bow = name === "luna_huntress",
        side = view === "side",
        back = view === "back"
    const casting = action === "casting",
        attack = action.startsWith("attacking"),
        second = action === "attacking2"
    const step = action === "walking" ? Math.sin((2 * Math.PI * i) / 9) : 0
    const lift = casting ? [0, 0.35, 0.8, 1, 1, 0.65, 0][i] : attack ? [0, 0.35, 0.7, 1, 0.85, 0.4, 0.15, 0][i] : 0
    const bob = action === "idle" ? Math.sin((i * Math.PI) / 2) * 0.65 : attack ? [0, -1, -2, -2, 1, 1, 0, 0][i] : Math.abs(step) - lift
    const shift = attack ? (side ? -1 : second ? -1 : 1) * [0, -1, -2, -2, 3, 2, 1, 0][i] : step
    const draw = attack && i < 4 ? lift : 0
    const bones: Record<string, BonePose> = {
        chest: { x: shift, y: bob },
        hair: { rot: step * 9 - shift * 3 + lift * 5 },
        head: { rot: casting ? lift * (side ? 10 : 4) : -shift * 1.5 },
        string: { sx: draw || 1 },
        // The arrow is drawn with its nock at x=48, 16px right of the glove pivot.
        shaft: { x: grip.x - joints.shaft.x },
    }
    for (const hand of ["L", "R"] as const) {
        const left = hand === "L",
            sign = left ? -1 : 1
        const shoulder = { x: 32 + shift + sign * (side ? 3 : 11), y: 29 + bob }
        let x = 32 + sign * (side ? 6 : 13) + step * sign * 2,
            y = 38 + bob,
            rot = 0
        if (warrior) {
            const striking = attack && second !== left
            const arc = striking ? [0, 20, 47, 70, -79, -115, -60, 0][i] : 0
            const cross = casting ? lift : 0
            x = 32 + sign * ((side ? 9 : 15) - cross * 11) + (striking && i >= 4 ? (side ? -10 : -sign * 8) * lift : 0)
            y = 36 + bob - lift * (striking ? 7 : 4)
            rot = side ? (left ? -12 : 16) + arc - sign * cross * 60 : sign * (12 + arc - 65 * cross) * (back ? -1 : 1)
        } else if (bow) {
            x = (side ? 15 : back ? 14 : 17) + shift - 3 * lift + (left ? 0 : 6 + 10 * draw)
            y = 35 + bob - 4 * lift
        } else if (left) {
            x = (side ? 16 : back ? 12 : 16) + shift - 4 * lift
            y = 38 + bob - 6 * lift
            rot = casting ? 12 - 16 * lift : (back ? 0 : 8) + step * 4 - lift * (second ? 45 : 32)
        } else {
            y -= lift * 10
            x -= lift * 6
        }
        const elbow = { x: (shoulder.x + x) / 2 + sign * 3, y: (shoulder.y + y) / 2 + 4 }
        bones["pad" + hand] = { x: shoulder.x - arm.x, y: shoulder.y - arm.y, rot: sign * lift * 20 }
        bones["upper" + hand] = sleeve(shoulder, elbow)
        bones["lower" + hand] = sleeve(elbow, { x, y })
        bones["hand" + hand] = { x: x - grip.x, y: y - grip.y, rot }
        bones["boot" + hand] = { x: sign * ((warrior ? 8 : 6) + (side ? step * 5 - 3 : step)), y: -Math.max(0, sign * step) * 4 }
    }
    return bones
}
export function lunarRig(name: Form) {
    const warrior = name === "luna_warrior",
        bow = name === "luna_huntress"
    const poses: Record<string, Pose> = {}
    for (const { action, frames } of clips)
        frames.forEach(({ pose }, i) => {
            const at = (v: RigView) => poseFor(name, action, i, v)
            poses[pose] = {
                views: { front: at("front"), side: at("side"), back: at("back") },
                effects: {
                    nocked: action.startsWith("attacking") && i < 4 ? 1 : 0,
                    taut: action.startsWith("attacking") && i > 0 && i < 4 ? 1 : 0,
                    loose: action.startsWith("attacking") && i > 0 && i < 4 ? 0 : 1,
                },
            }
        })
    const parts: PartDef[] = []
    const order = (view: RigView) => parts.filter((p) => p.view === view).map((p) => p.id)
    for (const view of views) {
        function add(key: string, bone: keyof typeof joints, effect?: string) {
            parts.push({ id: view + "-" + key, bone, view, layer: key === "shade" ? "shadow" : "body", effect })
        }
        add("shade", "root")
        add("bootL", "bootL")
        add("bootR", "bootR")
        function arms() {
            for (const h of ["R", "L"] as const) {
                add("upper" + h, `upper${h}`)
                add("lower" + h, `lower${h}`)
                add("pad" + h, `pad${h}`)
            }
            if (warrior) {
                add("glaiveL", "weaponL")
                add("glaiveR", "weaponR")
            } else if (bow) {
                add("bow", "weaponL")
                add("string", "string", "taut")
                add("loose", "weaponL", "loose")
                add("shaft", "shaft", "nocked")
            } else add("staff", "weaponL")
            add("gloveL", "handL")
            add("gloveR", "handR")
        }
        if (view === "back") arms()
        if (view !== "back") add("locks", "hair")
        if (!bow && view !== "back") add("mantle", "pelvis")
        add("outfit", "chest")
        if (view === "back") {
            if (!bow) add("mantle", "pelvis")
            add("locks", "hair")
        }
        add("face", "head")
        if (view !== "back") arms()
    }
    const sources = ["../luna/body.svg", "parts.svg"]
    if (warrior) {
        sources.push("trails.svg")
        for (const { id, view, pose } of trails(poses)) {
            parts.push({ id, view, bone: "root", layer: "fx", effect: id })
            poses[pose].effects = { ...poses[pose].effects, [id]: 1 }
        }
    }
    const skin: SkinDef = {
        name,
        parts,
        sources,
        drawOrder: { front: order("front"), side: order("side"), back: order("back") },
        outline: { color: "#111023", alphaThreshold: 100 },
        palette: { silver: "#dcfaff" },
        clips,
        ...(name === "luna" ? { portrait: { crop: { x: 10, y: 1, size: 44 } } } : {}),
    }
    return { rig, skin, poses }
}
// Top point of the crescent in each weapon group, before posing.
const tips = { front: -15, back: -14.1, side: -13.5 }
export function trails(poses: Record<string, Pose>) {
    const paths = []
    for (const clip of clips) {
        const hit = clip.frames.findIndex((f) => f.impact)
        if (hit < 1) continue
        const left = clip.action === "attacking1",
            hand = left ? "weaponL" : "weaponR"
        for (const view of Object.keys(tips) as RigView[]) {
            const tip = (pose: string) => apply(solveSkeleton(rig, poses[pose], view).get(hand)!, { x: 0, y: tips[view] })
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
