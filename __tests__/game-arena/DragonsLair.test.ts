import { readFileSync } from "node:fs"
import sharp from "sharp"
import { expect, it } from "vitest"
import { dragonsLair as lair } from "../../src/game/systems/Arena/themes/DragonsLair"
import { initialAppearance, resolveTheme, themes } from "../../src/game/systems/Arena/ArenaThemeRegistry"
import { ATMOSPHERE_FRAMES, validatePieces } from "../../src/game/systems/Arena/ArenaTheme"
import { compose } from "../../src/game/systems/Arena/ArenaComposition"
import { ArenaGeometry } from "../../src/game/systems/Arena/ArenaGeometry"
import { arenas } from "../../src/game/systems/Arena/ArenaPresets"
import { combine, dragonsLairArt } from "../../assets-src/arenas/dragons-lair/lair"
import { dust, gleam } from "../../assets-src/arenas/dragons-lair/atmosphere"
import { crack } from "../../assets-src/arenas/dragons-lair/floor"
import { dust as motes, fracture } from "../../assets-src/arenas/shared/art"

const theme = lair.id
it("registers a complete Covil do Dragão without shadowing existing art", () => {
    expect(new Set(themes.map((t) => t.id)).size).toBe(themes.length)
    expect(resolveTheme({ theme, seed: 42 }).label).toBe("Covil do Dragão")
    expect(initialAppearance.theme).toBe("dark-dungeon")
    const art = dragonsLairArt()
    expect(() => combine(art, { dust0: art.dust0 })).toThrow("dust0")
    validatePieces(lair, (key) => Object.hasOwn(art, key))
    for (const name of Object.keys(art)) expect(() => validatePieces(lair, (key) => key !== name)).toThrow(name)
})

it.each(arenas)("anchors smoke and treasure to the same seeded composition on $name", (def) => {
    const a = new ArenaGeometry(def)
    const room = (seed: number) => compose(a, { theme, seed })
    const first = room(42)
    const beds = first.pieces.filter((p) => p.frame === lair.riverBed)
    expect(beds.length).toBeGreaterThan(0)
    expect(first.effects.filter((p) => p.frame === lair.river).map(({ x, y, w, h }) => ({ x, y, w, h, frame: lair.riverBed }))).toEqual(
        beds,
    )
    expect(room(73).effects).not.toEqual(first.effects)
    expect(room(42)).toEqual(first)
    expect(first.theme.riverGlow).toBe("#ffb43920")
})

function crop(id: string, key: string) {
    const path = `public/assets/arenas/${id}`
    const { x, y, w, h } = JSON.parse(readFileSync(path + ".json", "utf8")).frames[key].frame
    return sharp(path + ".png").extract({ left: x, top: y, width: w, height: h })
}

it("packs the local cycles and scars and retains shared dungeon art", async () => {
    async function verify(id: string, key: string, input: Buffer) {
        const {
            data,
            info: { width, height },
        } = await crop(id, key).raw().toBuffer({ resolveWithObject: true })
        const expected = await sharp({ create: { width, height, channels: 4, background: "#00000000" } })
            .composite([{ input }])
            .raw()
            .toBuffer()
        expect(data.equals(expected), key).toBe(true)
        return data
    }
    for (const [prefix, draw, n] of [
        ["dust", dust, ATMOSPHERE_FRAMES],
        [lair.river, gleam, ATMOSPHERE_FRAMES],
        ["crack", crack, 4],
    ] as const) {
        const frames: Buffer[] = []
        for (let i = 0; i < n; i++) frames.push(await verify(theme, prefix + i, draw(i)))
        expect(new Set(frames.map((f) => f.toString("base64"))).size).toBe(n)
        if (n === ATMOSPHERE_FRAMES) {
            const delta = frames.map((f, i) => f.reduce((sum, v, j) => sum + Math.abs(v - frames[(i + 1) % n][j]), 0))
            expect(delta[n - 1]).toBeLessThanOrEqual(1.5 * Math.max(...delta.slice(0, -1)))
        }
    }
    await verify("dark-dungeon", "dust0", motes(0, false))
    await verify("dark-dungeon", "crack0", fracture(0))
}, 20000)

it("exposes different rib profiles on the west and east walls", async () => {
    async function profile(key: string) {
        const { data, info } = await crop(theme, key).raw().toBuffer({ resolveWithObject: true })
        let area = 0
        for (let i = 0; i < data.length; i += 4) {
            const [r, g, b] = data.subarray(i, i + 3)
            const bone = r > 150 && g > b && b > 75 && r > g && r < g * 1.4
            data[i + 3] = bone ? 255 : 0
            if (bone) area++
        }
        expect(area).toBeGreaterThan(500)
        return sharp(data, { raw: info })
    }
    for (const size of [96, 32, 16]) {
        const silhouettes = []
        for (const side of ["w", "e"])
            for (let i = 0; i < 4; i++) {
                const current = await masks(await profile(side + i), size !== 96, size)
                for (const other of silhouettes) expect(distinct(current, other), side + i).toBe(true)
                silhouettes.push(current)
            }
    }
})

it("lifts the claw away from the mouth while keeping the hinge anchored", async () => {
    const { active, mouth } = lair.interactives.chest
    let previous = Infinity
    let previousClasp = Infinity
    for (const key of active) {
        // Track the ivory bridge between the two outer talons in atlas pixels (2×).
        // The steel lid, brass lip and revealed gems do not span all three patches.
        const { data: rgba, info: size } = await crop(theme, key).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
        const ivory = (x: number, y: number) => {
            const i = (y * size.width + x) * 4
            const [r, g, b, a] = rgba.subarray(i, i + 4)
            return a > 180 && r > 150 && r > g && g > b && b > 65 && r < g * 1.35
        }
        const clasp = Array.from({ length: size.height }, (_, y) => y).find((y) =>
            [60, 73, 86].every((x) => ivory(x, y) && ivory(x + 1, y)),
        )
        expect(clasp, `garra ausente em ${key}`).toBeDefined()
        expect(clasp!).toBeLessThan(previousClasp)
        previousClasp = clasp!
        if (key === active[0]) {
            expect(clasp!).toBeGreaterThan(80)
            // At the base of the fork the dark clefts separate the three tips.
            expect([60, 65, 74, 81, 87].map((x) => rgba[((clasp! + 14) * size.width + x) * 4] > 100)).toEqual([
                true,
                false,
                true,
                false,
                true,
            ])
        }
        const at = (x: number, y: number) => rgba[8 * (size.width * y + x) + 3]
        expect(at(14, 31)).toBeGreaterThan(128)
        const top = Math.floor(rgba.findIndex((v, i) => i % 4 === 3 && v > 128) / (4 * size.width))
        expect(top).toBeGreaterThan(0)
        expect(top).toBeLessThan(previous)
        previous = top
        if (key === active.at(-1)) expect(at(mouth.x, mouth.y)).toBe(255)
    }
})

it("moves the scale and the mug in both states while keeping soot translucent", async () => {
    for (const role of ["shop", "tavern"] as const) {
        const part = lair.interactives[role]
        const states = []
        for (const cycle of [part.idle, part.active]) {
            const poses = new Set<string>()
            for (const name of cycle) {
                const { data, info } = await crop(theme, name).extractChannel("alpha").raw().toBuffer({ resolveWithObject: true })
                const tool = data.filter((_, i) => (role === "shop" ? i % info.width > 125 : i % info.width < 57))
                poses.add(Buffer.from(tool).toString("base64"))
            }
            // A pendulum crosses its neutral pose twice per cycle.
            expect(poses.size).toBeGreaterThanOrEqual(3)
            states.push(poses)
        }
        expect(states[0]).not.toEqual(states[1])
    }
    const maxAverageOverlayAlpha = 64
    for (const key of ["wear", "crack0", "crack1", "crack2", "crack3"]) {
        const alpha = await crop(theme, key).extractChannel("alpha").raw().toBuffer()
        expect(alpha.reduce((sum, v) => sum + v, 0) / alpha.length).toBeLessThanOrEqual(maxAverageOverlayAlpha)
    }
})

const minimumDifference = 0.015
// Compare stationary parts and the closed lid, before any animated gesture.
async function masks(input: sharp.Sharp, local: boolean, size = 96) {
    const alpha = await input.extractChannel("alpha").png().toBuffer()
    let image = sharp(alpha)
    if (local) {
        // Align the major axis of the solid region before normalizing the bounding box.
        const { data, info } = await image.greyscale().raw().toBuffer({ resolveWithObject: true })
        let n = 0,
            x = 0,
            y = 0,
            xy = 0,
            xx = 0,
            yy = 0
        data.forEach((v, i) => {
            if (v <= 128) return
            const u = i % info.width,
                w = Math.floor(i / info.width)
            n++
            x += u
            y += w
            xy += u * w
            xx += u * u
            yy += w * w
        })
        const angle = (Math.atan2(2 * (xy - (x * y) / n), xx - yy - (x * x - y * y) / n) * 90) / Math.PI
        const aligned = await sharp(alpha).rotate(-angle, { background: "#000" }).png().toBuffer()
        image = sharp(aligned).trim({ background: "#000", threshold: 1 })
    }
    const data = await image.resize(size, size, { fit: "fill" }).greyscale().raw().toBuffer()
    const area = data.map((v) => Number(v > 128))
    return [area, area.map((v, i) => Number(v && (!area[i - 1] || !area[i + 1] || !area[i - size] || !area[i + size])))]
}
function distinct(a: Uint8Array[], b: Uint8Array[]) {
    // A principal axis is invariant under a half turn.
    return a.every((m, i) =>
        [b[i], Buffer.from(b[i]).reverse()].every(
            (other) => m.filter((v, j) => v !== other[j]).length / m.filter((v, j) => v || other[j]).length > minimumDifference,
        ),
    )
}
it("rejects a recoloured and displaced copy even when its final contour differs", async () => {
    const key = lair.crown
    const copy = await crop(theme, key).rotate(90).tint("#bb00ff").extend({ left: 70, background: "#00000000" }).png().toBuffer()
    for (const local of [false, true]) expect(distinct(await masks(crop(theme, key), local), await masks(sharp(copy), local))).toBe(!local)
})
it("separates local and final silhouettes from every other arena", async () => {
    for (const key of ["shop-base", "tavern-base", "chest-active0", lair.crown])
        for (const local of [true, false]) {
            const own = await masks(crop(theme, key), local)
            for (const other of themes) {
                if (other.id === theme) continue
                const frame = key === lair.crown ? resolveTheme({ theme: other.id, seed: 42 }).crown : key
                if (frame) expect(distinct(own, await masks(crop(other.id, frame), local)), other.id + key).toBe(true)
            }
        }
}, 25000)
