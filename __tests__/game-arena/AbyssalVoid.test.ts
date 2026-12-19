import { it, expect } from "vitest"
import sharp from "sharp"
import { readFileSync } from "node:fs"
import { abyssalVoidArt } from "../../assets-src/arenas/abyssal-void/void"
import { dust, fracture } from "../../assets-src/arenas/shared/art"
import { abyssalVoid as theme } from "../../src/game/systems/Arena/themes/AbyssalVoid"
import { themes, initialAppearance, resolveTheme } from "../../src/game/systems/Arena/ArenaThemeRegistry"
import { ATMOSPHERE_FRAMES, validatePieces } from "../../src/game/systems/Arena/ArenaTheme"
import { compose, type Piece } from "../../src/game/systems/Arena/ArenaComposition"
import { arenas } from "../../src/game/systems/Arena/ArenaPresets"
import { ArenaGeometry } from "../../src/game/systems/Arena/ArenaGeometry"

it("registers Vazio Abissal once and rejects incomplete layers and invalid anchors", () => {
    expect(themes.filter((t) => t.id === "abyssal-void")).toEqual([theme])
    expect(theme.label).toBe("Vazio Abissal")
    expect(initialAppearance.theme).toBe("dark-dungeon")
    for (const key of [theme.riverBed, theme.crown, theme.column, theme.garland, "riftLight15", "voidCurrent0", "stone19"])
        expect(() => validatePieces(theme, (k) => k !== key)).toThrow(key)
    const { chest } = theme.interactives
    const invalidChest = { ...chest, mouth: { ...chest.mouth, x: chest.size } }
    const broken = { ...theme, interactives: { ...theme.interactives, chest: invalidChest } }
    expect(() => validatePieces(broken, () => true)).toThrow("mouth")
    expect(() => validatePieces(theme, (key, size) => key !== "chest-active3" || size === 96)).toThrow("chest-active3")
})

it.each(arenas)("reproduces the room and aligns both layers on $name", (def) => {
    const geometry = new ArenaGeometry(def)
    const build = (seed: number) => compose(geometry, { theme: theme.id, seed })
    const room = build(42)
    const rect = ({ x, y, w, h }: Piece) => [x, y, w, h]
    for (const [base, sequence] of [
        [theme.crown, theme.crownLight],
        [theme.riverBed, theme.river],
    ]) {
        const fixed = room.pieces.filter((p) => p.frame === base).map(rect)
        expect(fixed.length).toBeGreaterThan(0)
        expect(room.effects.filter((p) => p.frame === sequence).map(rect)).toEqual(fixed)
    }
    expect(build(73).effects).not.toEqual(room.effects)
    expect(build(42)).toEqual(room)
})

function crop(id: string, key: string) {
    const path = `public/assets/arenas/${id}`
    const { x, y, w, h } = JSON.parse(readFileSync(path + ".json", "utf8")).frames[key].frame
    return sharp(path + ".png").extract({ left: x, top: y, width: w, height: h })
}

it("packs local sources, preserves dungeon defaults and closes each atmospheric loop", async () => {
    const art = abyssalVoidArt()
    const pixels = new Map<string, Buffer>()
    for (const [key, input] of Object.entries({ ...art, defaultDust: dust(0, false), defaultCrack: fracture(0) })) {
        const frame = key === "defaultDust" ? "dust0" : key === "defaultCrack" ? "crack0" : key
        const {
            data,
            info: { width, height },
        } = await crop(frame === key ? theme.id : "dark-dungeon", frame)
            .ensureAlpha()
            .raw()
            .toBuffer({ resolveWithObject: true })
        const expected = await sharp({ create: { width, height, channels: 4, background: "#00000000" } })
            .composite([{ input }])
            .raw()
            .toBuffer()
        expect(data.equals(expected), key).toBe(true)
        pixels.set(key, data)
    }
    for (const prefix of ["dust", theme.river, theme.crownLight]) {
        const frames = Array.from({ length: ATMOSPHERE_FRAMES }, (_, i) => pixels.get(prefix + i)!)
        expect(new Set(frames.map((f) => f.toString("base64"))).size).toBe(frames.length)
        const steps = frames.map((a, i) => {
            const b = frames[(i + 1) % frames.length]
            return a.reduce((sum, v, j) => sum + Math.abs(v - b[j]), 0)
        })
        expect(steps.at(-1)!).toBeLessThanOrEqual(Math.max(...steps.slice(0, -1)) * 1.5)
    }
}, 20000)

it("keeps the clock shade inside the sky and joins the north segments without seams", async () => {
    for (const key of ["nw", "n0", "n1", "n2", "n3", "ne"]) {
        const { data, info } = await crop(theme.id, key).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
        const columns = key === "nw" ? [info.width - 1] : key === "ne" ? [0] : [0, info.width - 1]
        for (const x of columns) {
            const edge = Array.from({ length: 120 }, (_, y) => data.readUInt32BE(4 * (y * info.width + x)))
            expect(new Set(edge), key).toEqual(new Set([0x040615ff]))
        }
        if (key === "n0") {
            // A hard cut at y=59 changes a whole row at once. Ignore isolated stars.
            for (let y = 90; y < 130; y++) {
                let jumps = 0
                for (let x = 0; x < info.width; x++) {
                    const i = 4 * (y * info.width + x) + 2
                    if (Math.abs(data[i] - data[i - 4 * info.width]) > 5) jumps++
                }
                expect(jumps / info.width).toBeLessThan(0.15)
            }
        }
    }
})

it("extends the stone crossing past the tavern silhouette onto the first south ledge", async () => {
    for (const [key, points] of [
        ["sw", [[95, 76]]],
        ["s0", [[6, 76], [21, 48], [41, 24], [69, 10]]],
    ] as const) {
        const { data, info } = await crop(theme.id, key).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
        for (const [x, y] of points) {
            const pixel = 4 * (2 * y * info.width + 2 * x)
            expect(data[pixel], `${key} (${x},${y})`).toBeGreaterThan(85)
        }
    }
})

it("shows both amethyst facets above the plates when closed", async () => {
    const { active, pivot } = theme.interactives.chest
    const { data, info } = await crop(theme.id, active[0]).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    for (const offset of [-4, 4]) {
        const pixel = 4 * (78 * info.width + 2 * (pivot.x + offset))
        expect(data[pixel + 2]).toBeGreaterThan(220)
        expect(data[pixel]).toBeGreaterThan(135)
    }
})

it("retracts both plates and exposes the fixed delivery point", async () => {
    const { active, mouth, size, pivot } = theme.interactives.chest
    let previous = 0
    for (const key of active) {
        const { data, info } = await crop(theme.id, key).extractChannel("alpha").raw().toBuffer({ resolveWithObject: true })
        expect(info.width).toBe(size * 2)
        expect(info.height).toBe(size * 2)
        const columns = new Set<number>()
        data.forEach((v, i) => {
            if (v > 128) columns.add(i % info.width)
        })
        const span = Math.max(...columns) - Math.min(...columns)
        expect(span).toBeGreaterThan(previous)
        expect((Math.max(...columns) + Math.min(...columns) + 1) / 4).toBeCloseTo(pivot.x)
        previous = span
        if (key === active.at(-1)) expect(data[2 * (mouth.y * info.width + mouth.x)]).toBe(0)
    }
})

const minDifference = 0.015
async function masks(id: string, key: string, local: boolean) {
    const alpha = await crop(id, key).extractChannel("alpha").png().toBuffer()
    const image = sharp(alpha)
    if (local) image.trim({ background: "#000", threshold: 1 })
    const data = await image.resize(96, 96, { fit: "fill" }).greyscale().raw().toBuffer()
    const area = data.map((v) => Number(v > 128))
    const contour = area.map((v, i) => Number(v && (!area[i - 1] || !area[i + 1] || !area[i - 96] || !area[i + 96])))
    return [area, contour]
}
it("distinguishes area and contour in local and final coordinates", async () => {
    for (const local of [true, false])
        for (const key of ["shop-base", "tavern-base", "chest-active0", theme.crown]) {
            const own = await masks(theme.id, key, local)
            for (const other of themes) {
                if (other.id === theme.id) continue
                const frame = key === theme.crown ? resolveTheme({ theme: other.id, seed: 42 }).crown : key
                if (!frame) continue
                const ref = await masks(other.id, frame, local)
                own.forEach((mask, i) => {
                    const union = mask.filter((v, j) => v || ref[i][j]).length
                    expect(mask.filter((v, j) => v !== ref[i][j]).length / union, other.id + key).toBeGreaterThan(minDifference)
                })
            }
        }
}, 15000)
