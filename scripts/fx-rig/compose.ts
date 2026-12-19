export type FxCurve = number | [number, number, ("smooth" | "out")?][]
export type FxPalette = Record<string, string>
export type FxAnchor = { x: number; y: number }
export type FxOrientation = "right" | "radial"
export type FxPhase = [string, number]
export type FxClip = { fps: number; count: number; loop: boolean; phases: FxPhase[] }
export type FxLayer = {
    id: string
    draw: (time: number, random: () => number, p: FxPalette) => string
    x?: FxCurve
    y?: FxCurve
    rotation?: FxCurve
    sx?: FxCurve
    sy?: FxCurve
    opacity?: FxCurve
}
export interface FxRigDefinition {
    id: string
    seed: number
    width: number
    height: number
    anchor: FxAnchor
    /** Particle renderers center the packed rectangle and ignore trim offsets. */
    symmetricTrim?: boolean
    orientation: FxOrientation
    resolution: number
    clip: FxClip
    palette: FxPalette
    defs: (palette: FxPalette) => string
    layers: FxLayer[]
}
export function sample(curve: FxCurve, t: number): number {
    if (typeof curve === "number" && Number.isFinite(curve)) return curve
    if (
        !Array.isArray(curve) ||
        !curve.length ||
        curve.some(([x, y], i) => !(x >= 0 && x <= 1 && Number.isFinite(y)) || (i > 0 && curve[i - 1][0] >= x))
    )
        throw Error("Invalid FX curve")
    const i = curve.findIndex(([x]) => x >= t)
    if (i <= 0) return curve[i < 0 ? curve.length - 1 : 0][1]
    const [a, u] = curve[i - 1],
        [b, v, ease] = curve[i],
        f = (t - a) / (b - a)
    return u + (v - u) * (ease === "smooth" ? f * f * (3 - 2 * f) : ease === "out" ? 1 - (1 - f) ** 3 : f)
}
// Reset for every sample: seeking and exporting a single frame are order independent.
function stream(id: string, seed: number) {
    for (const char of id) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619)
    return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}
export type FxEmitter = { count: number; life: number; spread: number; cycles?: number }
export function emit(
    { count, life, spread, cycles }: FxEmitter,
    t: number,
    r: () => number,
    draw: (age: number, a: number, b: number, index: number) => string,
) {
    if (
        !Number.isSafeInteger(count) ||
        count < 0 ||
        !(life > 0 && Number.isFinite(life)) ||
        !(spread >= 0 && spread <= 1) ||
        (cycles !== undefined && (!Number.isInteger(cycles) || cycles < 0))
    )
        throw Error("Invalid emitter")
    let out = ""
    for (let i = 0; i < count; i++) {
        const delay = r() * spread,
            a = r(),
            b = r(),
            age = cycles ? ((t * cycles + 1 - delay) % 1) / life : (t - delay) / life
        if (age >= 0 && age < 1) out += draw(age, a, b, i)
    }
    return out
}
export function validate(rig: FxRigDefinition) {
    const { clip, width, height, anchor, layers, seed, resolution } = rig
    const positive = (x: number) => Number.isSafeInteger(x) && x > 0
    if (
        ![width, height, width * resolution, height * resolution, clip.count].every(positive) ||
        !(clip.fps > 0 && Number.isFinite(clip.fps)) ||
        !Number.isInteger(seed) ||
        ![anchor.x, anchor.y].every((n) => n >= 0 && n <= 1) ||
        !layers.length ||
        new Set(layers.map((l) => l.id)).size !== layers.length ||
        clip.phases[0]?.[1] !== 0
    )
        throw Error(`Invalid rig ${rig.id}`)
    sample(
        clip.phases.map(([, at]) => [at, 0]),
        0,
    )
    if (
        !/^[a-z][a-z0-9-]*$/.test(rig.id) ||
        !Number.isFinite((clip.count * 1000) / clip.fps) ||
        typeof clip.loop !== "boolean" ||
        !["right", "radial"].includes(rig.orientation) ||
        layers.some((l) => !l.id || typeof l.draw !== "function") ||
        Object.values(rig.palette).some((c) => !/^#[a-f0-9]{6}$/i.test(c))
    )
        throw Error(`Invalid FX references: ${rig.id}`)
}
export function compose(rig: FxRigDefinition, index: number) {
    const { clip, width, height, anchor, palette, layers, seed, resolution } = rig
    validate(rig)
    const t = index / clip.count
    const body = layers
        .map((l) => {
            const value = (c: FxCurve = 0) => sample(c, t)
            const opacity = value(l.opacity ?? 1)
            if (opacity < 0 || opacity > 1) throw Error(l.id)
            return `<g transform="translate(${value(l.x)} ${value(l.y)}) rotate(${value(l.rotation)}) scale(${value(l.sx ?? 1)} ${value(l.sy ?? l.sx ?? 1)})" opacity="${opacity}">${l.draw(t, stream(l.id, seed), palette)}</g>`
        })
        .join("")
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width * resolution * 3}" height="${height * resolution * 3}" viewBox="${-width * anchor.x} ${-height * anchor.y} ${width} ${height}"><defs>${rig.defs(palette)}</defs>${body}</svg>`
    if (/NaN|Infinity|undefined/.test(svg) || Array.from(svg.matchAll(/url\(#([^)]+)\)/g)).some(([, name]) => !svg.includes(`id="${name}"`)))
        throw Error(`Invalid drawing ${rig.id}`)
    return svg
}
