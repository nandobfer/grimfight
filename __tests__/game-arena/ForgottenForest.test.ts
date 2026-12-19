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
        expect(Object.keys(frames)).toHaveLength(96)
        await check("dust", leaves)
        await check("crack", crack, 4)
        await check(forest.river, roots)
        await check(forest.crownLight, sunlight)
    } else {
        await check("dust", (i) => dust(i, false))
        await check("crack", fracture, 4)
    }
})
