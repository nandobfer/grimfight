import { expect, it } from "vitest"
import { readFileSync } from "node:fs"
import sharp from "sharp"
import { forest } from "../../src/game/systems/Arena/themes/ForgottenForest"
import { initialAppearance, resolveTheme, themes } from "../../src/game/systems/Arena/ArenaThemeRegistry"
import { ATMOSPHERE_FRAMES, validatePieces } from "../../src/game/systems/Arena/ArenaTheme"
import { compose } from "../../src/game/systems/Arena/ArenaComposition"
import { ArenaGeometry } from "../../src/game/systems/Arena/ArenaGeometry"
import { arenas } from "../../src/game/systems/Arena/ArenaPresets"
import { leaves, roots, sunlight } from "../../assets-src/arenas/forgotten-forest/atmosphere"
import { crack } from "../../assets-src/arenas/forgotten-forest/floor"
import { dust, fracture } from "../../assets-src/arenas/shared/art"

it("registers one forest, keeps the default and rejects incomplete art", () => {
    expect(themes.filter((t) => t.id === forest.id)).toEqual([forest])
    expect(resolveTheme(initialAppearance).id).toBe("dark-dungeon")
    const resolve = (seed: number) => resolveTheme({ theme: forest.id, seed })
    expect(resolve(0).label).toBe("Floresta Esquecida")
    expect(resolve(0xffffffff).riverGlow).toBe(forest.riverGlow)
    for (const seed of [-1, 0.2, 0x100000000]) expect(() => resolve(seed)).toThrow()
    for (const key of [forest.crown, forest.column, forest.garland, "rootGlow15", "canopyLight15", "dust15", "crack3"]) {
        expect(() => validatePieces(forest, (name) => name !== key)).toThrow(key)
    }
})

it.each(arenas)("restores the arch, scattered leaves and firefly phases on $name", (def) => {
    const a = new ArenaGeometry(def)
    const room = (seed: number) => compose(a, { theme: forest.id, seed })
    const first = room(42)
    const facade = first.pieces.find((p) => p.frame === forest.crown)!
    const rays = first.effects.filter((p) => p.frame === forest.crownLight)
    expect(rays).toHaveLength(1)
    expect(rays[0]).toMatchObject({ ...facade, frame: forest.crownLight })
    for (const key of [forest.river, "dust"]) {
        const sides = first.effects.filter((p) => p.frame === key)
        expect(new Set(sides.map((p) => p.phase)).size).toBeGreaterThan(1)
        expect(sides.every((p) => p.x + p.w <= a.bounds.left || p.x >= a.bounds.right)).toBe(true)
    }
    expect(room(73).effects).not.toEqual(first.effects)
    expect(room(42)).toEqual(first)
})

it("joins both southern roots with level ends, including the corner sockets", async () => {
    const base = `public/assets/arenas/${forest.id}`
    const { frames } = JSON.parse(readFileSync(base + ".json", "utf8"))
    const { data, info } = await sharp(base + ".png").raw().toBuffer({ resolveWithObject: true })
    const profile = (name: string, fromRight: boolean, inset: number) => {
        const { x, y, w } = frames[name].frame
        const column = x + (fromRight ? w - 1 - inset : inset)
        // Opaque cores at y=48 and 58 in the 100-unit source, rasterized to 160 px.
        // Exclude the antialiased fringe blended with different stones and leaves.
        return [[69, 88], [90, 96]].map(([first, last]) => {
            const pixels = []
            for (let row = first; row <= last; row++) {
                const offset = ((y + row) * info.width + column) * info.channels
                pixels.push(data.readUInt32BE(offset))
            }
            return pixels
        })
    }
    const expected = profile("sw", true, 0)
    for (const name of ["sw", "s0", "s1", "s2", "s3", "se"]) {
        for (const inset of [0, 1, 2]) {
            if (name !== "sw") expect(profile(name, false, inset), `${name} left`).toEqual(expected)
            if (name !== "se") expect(profile(name, true, inset), `${name} right`).toEqual(expected)
        }
    }
})

it("shows a continuous band of exposed wood above the broken portal", async () => {
    const base = `public/assets/arenas/${forest.id}`
    const { frames } = JSON.parse(readFileSync(base + ".json", "utf8"))
    const { x, y, w, h } = frames[forest.crown].frame
    const pixels = await sharp(base + ".png").extract({ left: x, top: y, width: w, height: h }).raw().toBuffer()
    // Sweep the upper span between the two trunks at double resolution.
    for (let col = 2 * 56; col <= 2 * 120; col++) {
        let bark = 0
        for (let row = 0; row < 32; row++) {
            const start = (row * w + col) * 4
            const [r, g, b, a] = pixels.subarray(start, start + 4)
            if (a === 255 && r > 65 && r > 1.2 * g && g > b) bark++
        }
        expect(bark, `wood at x=${col / 2}`).toBeGreaterThanOrEqual(3)
    }
})

it.each([forest.id, "dark-dungeon"])("packs the intended overlays for %s", async (theme) => {
    const base = `public/assets/arenas/${theme}`
    const { frames } = JSON.parse(readFileSync(base + ".json", "utf8"))
    const { data, info } = await sharp(base + ".png")
        .raw()
        .toBuffer({ resolveWithObject: true })
    const check = async (prefix: string, draw: (i: number) => Buffer, count = ATMOSPHERE_FRAMES) => {
        const unique = new Set<string>()
        for (let i = 0; i < count; i++) {
            const { x, y, w, h } = frames[prefix + i].frame
            const pixels = await sharp(data, { raw: info })
                .extract({ left: x, top: y, width: w, height: h })
                .extractChannel("alpha")
                .raw()
                .toBuffer()
            const expected = await sharp(draw(i)).extractChannel("alpha").raw().toBuffer()
            expect(pixels.equals(expected), prefix + i).toBe(true)
            unique.add(pixels.toString("base64"))
        }
        expect(unique.size).toBe(count)
    }
    if (theme === forest.id) {
        expect(Object.keys(frames).filter(key=>!/^(shop|chest|tavern)-/.test(key))).toHaveLength(96)
        await check("dust", leaves)
        await check("crack", crack, 4)
        await check(forest.river, roots)
        await check(forest.crownLight, sunlight)
    } else {
        await check("dust", (i) => dust(i, false))
        await check("crack", fracture, 4)
    }
})
