import { it, expect } from "vitest"
import sharp from "sharp"
import { readFileSync } from "node:fs"
import { snow } from "../../assets-src/arenas/frozen-cathedral/atmosphere"
import { fracture } from "../../assets-src/arenas/frozen-cathedral/slate"
import { cathedral } from "../../src/game/systems/Arena/themes/FrozenCathedral"
import { initialAppearance, resolveTheme, themes } from "../../src/game/systems/Arena/ArenaThemeRegistry"
import { ATMOSPHERE_FRAMES, validatePieces } from "../../src/game/systems/Arena/ArenaTheme"
import { arenas } from "../../src/game/systems/Arena/ArenaPresets"
import { ArenaGeometry } from "../../src/game/systems/Arena/ArenaGeometry"
import { compose } from "../../src/game/systems/Arena/ArenaComposition"

it("registers the cathedral once without changing the default", () => {
    expect(themes.filter((t) => t.id === "frozen-cathedral")).toEqual([cathedral])
    expect(resolveTheme({ theme: cathedral.id, seed: 0xffffffff }).label).toBe("Catedral Congelada")
    expect(resolveTheme(initialAppearance).id).toBe("dark-dungeon")
    expect(() => resolveTheme({ theme: cathedral.id, seed: -1 })).toThrow()
    for (const name of ["rays15", "crystal15", "roseWindow", "buttress", "frostCornice", "crack3"]) {
        expect(() => validatePieces(cathedral, (frame) => frame !== name)).toThrow(name)
    }
})

it("keeps authored snow and fractures instead of replacing them with default overlays", async () => {
    const base = `public/assets/arenas/${cathedral.id}`
    const { frames } = JSON.parse(readFileSync(base + ".json", "utf8"))
    const { data, info } = await sharp(base + ".png")
        .raw()
        .toBuffer({ resolveWithObject: true })
    for (const [key, draw, count] of [
        ["dust", snow, ATMOSPHERE_FRAMES],
        ["crack", fracture, 4],
    ] as const) {
        for (let i = 0; i < count; i++) {
            const { x, y, w, h } = frames[key + i].frame
            const actual = await sharp(data, { raw: info }).extract({ left: x, top: y, width: w, height: h }).extractChannel("alpha").raw().toBuffer()
            const expected = await sharp(draw(i)).extractChannel("alpha").raw().toBuffer()
            expect(actual.equals(expected), key + i).toBe(true)
        }
    }
})

it.each(arenas)("aligns one light with the window on $name and restores phases", (def) => {
    const geometry = new ArenaGeometry(def)
    const room = (seed: number) => compose(geometry, { theme: cathedral.id, seed })
    const first = room(42)
    const facade = first.pieces.find((p) => p.frame === cathedral.crown)!
    const light = first.effects.filter((e) => e.frame === cathedral.crownLight)
    expect(light).toHaveLength(1)
    expect(light[0]).toMatchObject({ ...facade, frame: cathedral.crownLight })
    expect(room(73).effects).not.toEqual(first.effects)
    expect(room(42)).toEqual(first)
})
