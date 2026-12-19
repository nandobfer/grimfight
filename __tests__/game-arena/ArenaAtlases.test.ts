import { it, expect } from "vitest"
import sharp from "sharp"
import { readFileSync } from "node:fs"
import { arenas } from "../../src/game/systems/Arena/ArenaPresets"
import { ArenaGeometry } from "../../src/game/systems/Arena/ArenaGeometry"
import { compose } from "../../src/game/systems/Arena/ArenaComposition"
import { themes } from "../../src/game/systems/Arena/ArenaThemeRegistry"
import { ATMOSPHERE_FRAMES, validatePieces } from "../../src/game/systems/Arena/ArenaTheme"

it('keeps the dungeon corners free of baked orange light even in Canvas', async () => {
    const path = 'public/assets/arenas/dark-dungeon'
    const { frames } = JSON.parse(readFileSync(path + '.json', 'utf8'))
    for (const key of ['nw', 'ne', 'sw', 'se']) {
        const { x, y, w, h } = frames[key].frame
        const pixels = await sharp(path + '.png').extract({ left: x, top: y, width: w, height: h }).ensureAlpha().raw().toBuffer()
        let orange = 0
        for (let i = 0; i < pixels.length; i += 4) {
            if (pixels[i] > 80 && pixels[i] > 2 * pixels[i + 2]) orange++
        }
        expect(orange, key).toBe(0)
    }
})

it.each([['infernal-throne','lava'],['frozen-cathedral','crystal'],['forgotten-forest','rootGlow'],['necropolis','souls'],['celestial-temple','clouds'],['abyssal-void','voidCurrent'],['dragons-lair','treasureGleam']])('joins the RGBA profiles of %s segments in any pair of phases', async (theme, channel) => {
    const path = 'public/assets/arenas/' + theme
    const { frames } = JSON.parse(readFileSync(path + '.json', 'utf8'))
    const { data, info } = await sharp(path + '.png').ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    const row = (phase: number, bottom: boolean) => {
        const { x, y, w, h } = frames[channel + phase].frame
        const start = ((y + (bottom ? h - 1 : 0)) * info.width + x) * info.channels
        return data.subarray(start, start + w * info.channels)
    }
    const profile = row(0, false)
    if (['souls','clouds','voidCurrent','treasureGleam'].includes(channel)) expect(profile.every(v => v === 0)).toBe(true)
    else expect(new Set(profile).size).toBeGreaterThan(4)
    for (let phase = 0; phase < ATMOSPHERE_FRAMES; phase++) {
        expect(row(phase, true).equals(profile), `bottom ${phase}`).toBe(true)
        expect(row(phase, false).equals(profile), `top ${phase}`).toBe(true)
    }
})
it.each(themes)("validates pixels, padding and all references for $id", async (theme) => {
    const path = "public/assets/arenas/" + theme.id
    const { frames, meta } = JSON.parse(readFileSync(path + ".json", "utf8"))
    validatePieces(theme, (name) => Object.hasOwn(frames, name))
    expect(() => validatePieces(theme, (name) => name !== "dust15")).toThrow("dust15")
    const { data, info } = await sharp(path + ".png")
        .extractChannel("alpha")
        .raw()
        .toBuffer({ resolveWithObject: true })
    expect(meta.size).toEqual({ w: info.width, h: info.height })
    expect(Math.max(info.width, info.height)).toBeLessThanOrEqual(2048)
    for (let i = 0; i < theme.stones; i++) expect(frames["stone" + i]).toBeDefined()
    for (const id of Object.keys(frames)) {
        const { x, y, w, h } = frames[id].frame
        let opaque = 0,
            spill = 0
        for (let j = -1; j <= h; j++)
            for (let i = -1; i <= w; i++) {
                const alpha = data[(y + j) * info.width + x + i]
                if (j < 0 || i < 0 || i === w || j === h) spill += alpha
                else if (id.startsWith('stone') ? alpha === 255 : alpha > 0) opaque++
            }
        expect(spill, id).toBe(0)
        expect(opaque, id).toBeGreaterThan(0)
        if (id.startsWith("stone")) expect(opaque).toBe(w * h)
    }
    for (const def of arenas) {
        const plan = compose(new ArenaGeometry(def), { theme: theme.id, seed: 42 })
        for (const p of plan.pieces) expect(frames[p.frame]).toBeDefined()
        for (const p of plan.effects) for (let i = 0; i < 16; i++) expect(frames[p.frame + i]).toBeDefined()
    }
})
