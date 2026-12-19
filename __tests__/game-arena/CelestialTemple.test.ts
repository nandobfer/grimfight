import { readFileSync } from "node:fs"
import { createHash } from "node:crypto"
import { it, expect } from "vitest"
import sharp from "sharp"
import { celestialTempleArt } from "../../assets-src/arenas/celestial-temple/temple"
import { dust, fracture } from "../../assets-src/arenas/shared/art"
import { celestialTemple as temple } from "../../src/game/systems/Arena/themes/CelestialTemple"
import { themes, initialAppearance, resolveTheme } from "../../src/game/systems/Arena/ArenaThemeRegistry"
import { validatePieces, ATMOSPHERE_FRAMES } from "../../src/game/systems/Arena/ArenaTheme"
import { compose } from "../../src/game/systems/Arena/ArenaComposition"
import { arenas } from "../../src/game/systems/Arena/ArenaPresets"
import { ArenaGeometry } from "../../src/game/systems/Arena/ArenaGeometry"

const theme = temple.id
it("registers Templo Celestial once and rejects incomplete art before rendering", () => {
    expect(themes.filter((t) => t.id === theme)).toEqual([temple])
    expect(resolveTheme({ theme, seed: 42 }).label).toBe("Templo Celestial")
    expect(initialAppearance.theme).toBe("dark-dungeon")
    for (const key of [
        "sunDisc",
        "marbleColumn",
        "blueDrape",
        "skyGallery",
        "clouds15",
        "sunbeams15",
        "dust15",
        "crack3",
        "stone19",
        "chest-active5",
    ])
        expect(() => validatePieces(temple, (name) => name !== key)).toThrow(key)
})

it.each(arenas)("aligns shafts and clouds with fixed architecture on $name", (def) => {
    const arena = new ArenaGeometry(def)
    const room = (seed: number) => compose(arena, { theme, seed })
    const first = room(42)
    for (const [base, effect] of [
        [temple.riverBed, temple.river],
        [temple.crown, temple.crownLight],
    ]) {
        const fixed = first.pieces.filter((p) => p.frame === base)
        expect(fixed.length).toBeGreaterThan(0)
        expect(first.effects.filter((p) => p.frame === effect).map(({ x, y, w, h }) => ({ x, y, w, h }))).toEqual(
            fixed.map(({ x, y, w, h }) => ({ x, y, w, h })),
        )
    }
    expect(first.theme.riverGlow).toBe("#bfe8ff26")
    expect(room(73).effects).not.toEqual(first.effects)
    expect(room(42)).toEqual(first)
})

function crop(id: string, name: string) {
    const path = `public/assets/arenas/${id}`
    const { x, y, w, h } = JSON.parse(readFileSync(path + ".json", "utf8")).frames[name].frame
    return sharp(path + ".png").extract({ left: x, top: y, width: w, height: h })
}

it("packs the temple sources and preserves shared dungeon fallbacks", async () => {
    const art = celestialTempleArt()
    const hashes = new Map<string, string>()
    const path = `public/assets/arenas/${theme}`
    const { frames } = JSON.parse(readFileSync(path + ".json", "utf8"))
    const atlas = await sharp(path + ".png")
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true })
    async function verify(key: string, input: Buffer, dungeon = false) {
        const { x, y, w: width, h: height } = frames[key].frame
        const data = dungeon ? await crop("dark-dungeon", key).raw().toBuffer() : Buffer.alloc(width * height * 4)
        if (!dungeon) {
            for (let row = 0; row < height; row++) {
                const offset = ((y + row) * atlas.info.width + x) * 4
                atlas.data.copy(data, row * width * 4, offset, offset + width * 4)
            }
        }
        const source = await sharp({ create: { width, height, channels: 4, background: "#00000000" } })
            .composite([{ input }])
            .raw()
            .toBuffer()
        expect(data.equals(source), key).toBe(true)
        return data
    }
    for (const [name, input] of Object.entries(art)) {
        const data = await verify(name, input)
        hashes.set(name, createHash("sha256").update(data).digest("hex"))
    }
    for (const [prefix, length] of [
        ["clouds", ATMOSPHERE_FRAMES],
        ["sunbeams", ATMOSPHERE_FRAMES],
        ["dust", ATMOSPHERE_FRAMES],
        ["stone", 20],
        ["crack", 4],
        ["s", 4],
        ["n", 4],
        ["e", 4],
        ["w", 4],
    ] as const) {
        const variants = Array.from({ length }, (_, i) => hashes.get(prefix + i))
        expect(variants).not.toContain(undefined)
        expect(new Set(variants).size, prefix).toBe(length)
    }
    await verify("dust0", dust(0, false), true)
    await verify("crack0", fracture(0), true)
}, 15000)

it("drifts across the opening in one direction even from the last frame to the first", async () => {
    const frames = await Promise.all(
        Array.from({ length: ATMOSPHERE_FRAMES }, (_, i) =>
            crop(theme, `clouds${i}`).extractChannel("alpha").raw().toBuffer({ resolveWithObject: true }),
        ),
    )
    const { width, height } = frames[0].info
    for (const [phase, { data }] of frames.entries()) {
        const next = frames[(phase + 1) % frames.length].data
        let forward = 0,
            backward = 0
        for (let y = 0; y < height; y++)
            for (let x = 12; x < width - 12; x++) {
                const k = y * width + x
                forward += Math.abs(data[k] - next[k + 4])
                backward += Math.abs(data[k] - next[k - 4])
            }
        expect(forward, `phase ${phase}`).toBeLessThan(backward * 0.05)
    }
})

it.each(arenas)("keeps the cloud path clear of balusters and the clock clear of gold on $name", async (def) => {
    const a = new ArenaGeometry(def)
    const { pieces, effects, anchors } = compose(a, { theme, seed: 42 })
    for (const cloud of effects.filter((p) => p.frame === temple.river)) {
        const inset = Math.min(cloud.x - anchors.left, anchors.right - cloud.x - cloud.w)
        expect(inset).toBeGreaterThan(66) // outermost tip of the brass finial
        expect(inset + cloud.w).toBeLessThanOrEqual(91) // inner marble jamb
    }
    const clockX = a.x + anchors.timerBesideThrone
    for (const panel of pieces.filter((p) => /^n\d$/.test(p.frame))) {
        const {
            data,
            info: { width, height },
        } = await crop(theme, panel.frame).raw().toBuffer({ resolveWithObject: true })
        for (let x = 0; x < width; x++) {
            if (Math.abs(panel.x + ((x + 0.5) * panel.w) / width - clockX) > 24) continue
            for (let y = 8; y < height * 0.68; y++) {
                if (data[(y * width + x) * 4 + 1] > 90) throw Error(`Bright detail behind the clock at ${panel.frame} ${x},${y}`)
            }
        }
    }
})

it("keeps the hinge fixed and progressively uncovers the delivery point", async () => {
    const { mouth, active } = temple.interactives.chest
    let previous = Infinity
    for (const key of active) {
        const { data, info } = await crop(theme, key).extractChannel("alpha").raw().toBuffer({ resolveWithObject: true })
        for (const x of [18, 56]) expect(data[(31 * info.width + x) * 2]).toBe(255)
        const top = Math.floor(data.findIndex((a) => a > 128) / info.width)
        expect(top).toBeGreaterThan(0)
        expect(top).toBeLessThan(previous)
        previous = top
        if (key === active.at(-1)) expect(data[(mouth.y * info.width + mouth.x + 10) * 2]).toBeLessThan(128)
    }
})

it("distinguishes local silhouettes after removing tint, translation and scale", async () => {
    async function mask(id: string, key: string) {
        const alpha = await crop(id, key).extractChannel("alpha").png().toBuffer()
        return sharp(alpha).trim({ background: "#000", threshold: 1 }).resize(96, 96, { fit: "fill" }).greyscale().raw().toBuffer()
    }
    for (const key of ["shop-base", "tavern-base", "chest-active0", temple.crown]) {
        const own = await mask(theme, key)
        for (const other of themes) {
            if (other.id === theme) continue
            const frame = key === temple.crown ? resolveTheme({ theme: other.id, seed: 0 }).crown : key
            if (!frame) continue
            const ref = await mask(other.id, frame)
            const different = own.filter((v, i) => v > 128 !== ref[i] > 128)
            expect(different.length / own.length, other.id + key).toBeGreaterThan(0.025)
        }
    }
})
