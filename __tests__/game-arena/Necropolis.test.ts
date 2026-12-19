import { expect, it } from "vitest"
import sharp from "sharp"
import { readFileSync } from "node:fs"
import { necropolis } from "../../src/game/systems/Arena/themes/Necropolis"
import { themes, initialAppearance, resolveTheme } from "../../src/game/systems/Arena/ArenaThemeRegistry"
import { compose } from "../../src/game/systems/Arena/ArenaComposition"
import { ArenaGeometry } from "../../src/game/systems/Arena/ArenaGeometry"
import { arenas } from "../../src/game/systems/Arena/ArenaPresets"
import { validatePieces, ATMOSPHERE_FRAMES } from "../../src/game/systems/Arena/ArenaTheme"
import { fog, souls } from "../../assets-src/arenas/necropolis/atmosphere"
import { crack } from "../../assets-src/arenas/necropolis/floor"

const theme = necropolis.id
it("registers Necrópole once and validates even unused art", () => {
    expect(new Set(themes.map((t) => t.id)).size).toBe(themes.length)
    expect(themes.filter((t) => t.id === theme)).toEqual([necropolis])
    expect(initialAppearance.theme).toBe("dark-dungeon")
    for (const seed of [0, 0xffffffff]) expect(resolveTheme({ theme, seed }).label).toBe("Necrópole")
    for (const seed of [-1, 0.5, 2 ** 32]) expect(() => resolveTheme({ theme, seed })).toThrow()
    for (const key of ["mausoleum", "ossuary", "fetters", "soulNiche", "souls15", "dust15", "crack3", "stone19"])
        expect(() => validatePieces(necropolis, (k) => k !== key)).toThrow(key)
})
it.each(arenas)("restores masonry and margin phases on $name", (def) => {
    const a = new ArenaGeometry(def)
    const room = (seed: number) => compose(a, { theme, seed })
    const first = room(42)
    const niches = first.pieces.filter((p) => p.frame === "soulNiche")
    expect(niches.length).toBeGreaterThan(0)
    expect(first.effects.filter((p) => p.frame === "souls").map(({ x, y, w, h }) => ({ x, y, w, h }))).toEqual(
        niches.map(({ x, y, w, h }) => ({ x, y, w, h })),
    )
    expect(room(73).effects).not.toEqual(first.effects)
    expect(room(42)).toEqual(first)
    for (const p of first.effects) expect(p.x + p.w <= a.bounds.left || p.x >= a.bounds.right).toBe(true)
    expect(first.theme.riverGlow).toMatch(/^#42f9ad/)
})

function crop(id: string, key: string) {
    const path = `public/assets/arenas/${id}`
    const { x, y, w, h } = JSON.parse(readFileSync(path + ".json", "utf8")).frames[key].frame
    return sharp(path + ".png").extract({ left: x, top: y, width: w, height: h })
}
it("packs the authored wisps, fog and fractures with distinct phases", async () => {
    for (const [prefix, draw, count] of [
        ["souls", souls, ATMOSPHERE_FRAMES],
        ["dust", fog, ATMOSPHERE_FRAMES],
        ["crack", crack, 4],
    ] as const) {
        const phases = new Set<string>()
        for (let i = 0; i < count; i++) {
            const {
                data: rgba,
                info: { width, height },
            } = await crop(theme, prefix + i)
                .ensureAlpha()
                .raw()
                .toBuffer({ resolveWithObject: true })
            // Match Sharp's premultiplication rounding on the transparent atlas.
            const source = await sharp({ create: { width, height, channels: 4, background: "#00000000" } })
                .composite([{ input: draw(i) }])
                .raw()
                .toBuffer()
            expect(rgba.equals(source), prefix + i).toBe(true)
            if (prefix === "souls") {
                for (let offset = 0; offset < rgba.length; offset += 4) {
                    if (rgba[offset + 3] > 30 && rgba[offset + 1] < 150) throw Error(`Masonry in souls${i}`)
                }
            }
            phases.add(rgba.toString("base64"))
        }
        expect(phases.size).toBe(count)
    }
})
it("keeps both stone rails and the recessed opening in the static atlas piece", async () => {
    const { data, info } = await crop(theme, "soulNiche").ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    const pixel = (x: number, y: number) => data.readUInt32BE((y * info.width + x) * 4)
    for (const x of [10, 38]) {
        expect(pixel(x, 0)).toBe(pixel(x, info.height - 1))
        expect(pixel(x, 0) & 255).toBe(255)
        expect(pixel(x, 0)).not.toBe(pixel(24, 0))
    }
    expect(pixel(24, 160) & 255).toBe(255)
    expect(pixel(24, 160)).not.toBe(pixel(24, 0))
})
it("slides the same solid lid without shrinking or clipping it", async () => {
    let previous = Infinity,
        shape: Buffer | undefined
    for (const frame of necropolis.interactives.chest.active) {
        const { data, info } = await crop(theme, frame).extractChannel("alpha").raw().toBuffer({ resolveWithObject: true })
        const start = data.findIndex((v) => v > 0)
        expect(start).toBeLessThan(previous)
        expect(start).toBeGreaterThan(info.width)
        previous = start
        const mask = data.subarray(start, data.findLastIndex((v) => v > 0) + 1)
        if (shape) expect(mask.equals(shape)).toBe(true)
        shape = mask
    }
})
// Compare stationary local geometry, independent of tint and world placement.
const MIN_DIFFERENT_AREA = 0.025
it("has original local silhouettes before projection", async () => {
    for (const key of ["shop-base", "tavern-base", "chest-active0", "mausoleum"]) {
        const mask = async (id: string, key: string) => {
            const alpha = await crop(id, key).extractChannel("alpha").png().toBuffer()
            return sharp(alpha).trim({ background: "#000", threshold: 1 }).resize(96, 96, { fit: "fill" }).greyscale().raw().toBuffer()
        }
        const local = await mask(theme, key)
        for (const other of themes) {
            if (other.id === theme) continue
            const frame = key === "mausoleum" ? resolveTheme({ theme: other.id, seed: 0 }).crown : key
            if (!frame) continue
            const reference = await mask(other.id, frame)
            const mismatch = local.filter((v, i) => v > 128 !== reference[i] > 128)
            expect(mismatch.length / local.length, other.id + key).toBeGreaterThan(MIN_DIFFERENT_AREA)
        }
    }
})

it("leaves no spectral source behind the controls and joins the stepped ledges", async () => {
    for (const key of ["nw", "ne", "sw", "se"]) {
        const pixels = await crop(theme, key).ensureAlpha().raw().toBuffer()
        let green = 0
        for (let i = 0; i < pixels.length; i += 4) if (pixels[i + 1] > 100 && pixels[i + 1] > pixels[i] * 1.3) green++
        expect(green, key).toBe(0)
    }
    for (const side of ["n", "s"]) {
        for (const suffix of ["w", "0", "1", "2", "3", "e"]) {
            const { data, info } = await crop(theme, side + suffix)
                .ensureAlpha()
                .raw()
                .toBuffer({ resolveWithObject: true })
            // A recessed joint at both ends crosses the two continuous stone courses.
            for (const x of [0, info.width - 1]) {
                const pixel = (y: number) => data[(info.width * y + x) * 4]
                expect(pixel(128)).toBeGreaterThan(pixel(124))
                expect(pixel(139)).toBeGreaterThan(pixel(142))
            }
        }
    }
})
