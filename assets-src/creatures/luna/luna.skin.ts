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
// Chest displacement, lean, and the two grips (x, y, unwrapped angle).
type Strike = [number, number, number, number, number, number, number, number, number]
const guard: Strike = [0, 0, 0, 17, 36, -12, 47, 36, 12]
const strikes: Record<"attacking1" | "attacking2" | "casting", Strike[]> = {
    attacking1: [
        guard,
        [-1, -1, -4, 15, 33, -22, 46, 35, 17],
        [-2, -2, -8, 13, 29, -35, 44, 34, 24],
        [-3, -2, -12, 12, 30, -55, 43, 33, 31],
        [3, 2, 10, 32, 42, 88, 51, 32, 26],
        [4, 2, 13, 36, 40, 108, 52, 33, 18],
        [2, 1, 6, 25, 38, 40, 49, 35, 10],
        guard,
    ],
    attacking2: [
        guard,
        [1, 1, 4, 18, 35, -16, 49, 38, 32],
        [2, 2, 8, 19, 33, -22, 51, 40, 62],
        [3, 3, 12, 21, 32, -27, 52, 40, 102],
        [-3, -2, -10, 13, 37, -18, 33, 37, -34],
        [-1, -1, -4, 16, 36, -14, 41, 34, -35],
    ],
    casting: [
        [0, 2, 0, 29, 40, 54, 35, 40, -54],
        [0, 0, 0, 21, 37, -4, 43, 37, 4],
        [0, -2, 0, 10, 33, -72, 54, 33, 72],
        [0, -1, 0, 11, 35, -94, 53, 35, 94],
        [0, 1, 0, 13, 37, -64, 51, 37, 64],
        [0, 0, 0, 16, 37, -30, 48, 37, 30],
        guard,
    ],
}
// In profile both blows travel towards screen left. Keep the far blade clear of the near wrist.
const profile: Record<keyof typeof strikes, [number, number, number, number, number, number][]> = {
    attacking1: [
        [23, 36, -12, 41, 36, 16],
        [24, 32, 4, 42, 35, 19],
        [26, 27, 22, 43, 34, 23],
        [29, 25, 38, 44, 34, 26],
        [14, 37, -83, 38, 32, 23],
        [15, 40, -112, 37, 34, 19],
        [20, 38, -56, 39, 35, 18],
        [23, 36, -12, 41, 36, 16],
    ],
    attacking2: [
        [23, 36, -12, 41, 36, 16],
        [24, 34, -18, 39, 38, -20],
        [26, 33, -22, 35, 40, -68],
        [28, 32, -24, 30, 40, -116],
        [32, 38, -16, 16, 30, -26],
        [26, 37, -12, 32, 31, 5],
    ],
    casting: [
        [22, 35, 39, 28, 35, -44],
        [17, 32, -18, 29, 31, -6],
        [13, 32, -80, 37, 29, 54],
        [15, 36, -95, 41, 32, 78],
        [17, 37, -65, 42, 34, 56],
        [21, 37, -32, 42, 35, 28],
        [23, 36, -12, 41, 36, 16],
    ],
}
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
    const move = warrior && action !== "walking" && action !== "idle" ? action : undefined
    const strike = move && strikes[move][i]
    const lean = strike ? strike[2] * (side && second ? -1 : 1) : 0
    const weight = strike ? (side && !second ? -strike[0] : strike[0]) : shift
    const rise = strike ? strike[1] : bob
    const draw = attack && i < 4 ? lift : 0
    const bones: Record<string, BonePose> = {
        chest: { x: weight, y: rise, rot: lean },
        ...(strike ? { pelvis: { x: weight * 0.4, rot: lean * 0.28 } } : {}),
        hair: { rot: strike ? -lean * 1.4 - rise * 3 : step * 9 - shift * 3 + lift * 5 },
        head: { rot: strike ? -lean * 0.7 + rise : casting ? lift * (side ? 10 : 4) : -shift * 1.5 },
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
            if (strike && move) {
                const [lx, ly, lr, rx, ry, rr] = side ? profile[move][i] : strike.slice(3)
                x = left ? lx : rx
                y = (left ? ly : ry) - (back ? 4 * lift : 0)
                rot = (left ? lr : rr) + (back ? -sign * 24 * (1 - lift) : 0)
                shoulder.x = 32 + weight + sign * (side ? 3 : 11) + lean * 0.18
                shoulder.y = 29 + rise + sign * lean * (side ? 0.05 : 0.16)
            } else {
                x = 32 + sign * (side ? 9 : 15)
                y = 36 + bob
                rot = side ? (left ? -12 : 16) : sign * 12 * (back ? -1 : 1)
            }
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
        bones["boot" + hand] = {
            x: sign * ((warrior ? 8 : 6) + (side ? step * 5 - 3 : step)) + (strike ? weight * 0.45 + sign * lift : 0),
            y: -Math.max(0, sign * step) * 4,
        }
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
            const part: PartDef = { id, view, bone: "root", layer: "fx", effect: id }
            const behind = view === "back" || (view === "side" && id.endsWith("R"))
            const before = behind ? "upperR" : "glaiveL"
            parts.splice(
                parts.findIndex((p) => p.id === `${view}-${before}`),
                0,
                part,
            )
            poses[pose].effects = { ...poses[pose].effects, [id]: 1 }
        }
        const far = parts.filter((p) => /^side-(upperR|lowerR|padR|gloveR|glaiveR)$/.test(p.id) || /^trail-side-.*R$/.test(p.id))
        for (const p of far) parts.splice(parts.indexOf(p), 1)
        parts.splice(
            parts.findIndex((p) => p.id === "side-locks"),
            0,
            ...far,
        )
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
        const cast = clip.action === "casting"
        const start = cast ? 0 : clip.frames.findIndex((f) => f.impact) - 1
        if (start < 0) continue
        for (const hand of cast ? ["L", "R"] : [clip.action === "attacking1" ? "L" : "R"])
            for (const view of views) {
                const samples: Point[] = [],
                    points: Point[] = []
                const wrist = (i: number) => solveSkeleton(rig, poses[clip.frames[i].pose], view).get("weapon" + hand)!
                const tip = (i: number) => apply(wrist(i), { x: 0, y: tips[view] })
                points.push(tip(start))
                samples.push(tip(start))
                for (let i = start; i <= start + (cast ? 3 : 2); i++) {
                    const pose = clip.frames[i].pose,
                        id = `trail-${view}-${pose}-${hand}`
                    const fading = i === start + (cast ? 3 : 2)
                    if (i > start) {
                        const a = wrist(i - 1),
                            b = wrist(i)
                        const angle = Math.atan2(a[1], a[0]),
                            turn = Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1])
                        for (let j = 1; j < 16; j++) {
                            const t = j / 16,
                                r = angle + turn * t
                            samples.push({
                                x: a[4] + (b[4] - a[4]) * t - Math.sin(r) * tips[view],
                                y: a[5] + (b[5] - a[5]) * t + Math.cos(r) * tips[view],
                            })
                        }
                        samples.push(tip(i))
                        points.push(tip(i))
                    }
                    paths.push({ id, view, pose, hand, points: [...points], samples: [...samples], fading })
                }
            }
    }
    return paths
}
const xy = (p: Point) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`
function ribbon(samples: Point[], width: number, color: string, opacity: number) {
    const inside = samples.map((p, i) => {
        const a = samples[Math.max(0, i - 1)],
            b = samples[Math.min(samples.length - 1, i + 1)]
        const t = i / (samples.length - 1),
            w = (width * Math.sin(Math.PI * t ** 1.6)) / Math.max(0.01, Math.hypot(b.x - a.x, b.y - a.y))
        return { x: p.x - (b.y - a.y) * w, y: p.y + (b.x - a.x) * w }
    })
    return `<path fill="${color}" opacity="${opacity}" d="M${[...samples, ...inside.reverse()].map(xy).join(" ")}Z"/>`
}
export function trailSvg(poses: Record<string, Pose>) {
    const groups = trails(poses).map(({ id, samples, fading }) => {
        const end = samples[samples.length - 1]
        const glint = `<path transform="translate(${xy(end)})" fill="#edffff" d="M0 -3L.6 -.6 2 0 .6 .6 0 3-.6 .6-2 0-.6-.6Z"/>`
        if (samples.length === 1) return `<g id="${id}">${glint}</g>`
        const arc = fading ? samples.slice(Math.floor(samples.length * 0.45)) : samples
        const start = arc[0],
            w = fading ? 3 : 6
        return `<g id="${id}" opacity="${fading ? 0.44 : 1}"><linearGradient id="${id}-ice" gradientUnits="userSpaceOnUse" x1="${start.x}" y1="${start.y}" x2="${end.x}" y2="${end.y}"><stop stop-color="#8060ff" stop-opacity=".1"/><stop offset=".65" stop-color="#36bfff"/><stop offset="1" stop-color="#efffff"/></linearGradient>${ribbon(arc, w * 1.6, "#395bea", 0.29)}${ribbon(arc, w, `url(#${id}-ice)`, 0.88)}${ribbon(arc, w * 0.34, "#ecffff", 0.97)}${glint}</g>`
    })
    return `<svg xmlns="http://www.w3.org/2000/svg">\n${groups.join("\n")}\n</svg>\n`
}
