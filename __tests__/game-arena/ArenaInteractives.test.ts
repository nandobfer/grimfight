import { it, expect } from "vitest"
import { themes } from "../../src/game/systems/Arena/ArenaThemeRegistry"
import { roles, validateInteractives } from "../../src/game/systems/Arena/ArenaInteractives"
import { validatePieces } from "../../src/game/systems/Arena/ArenaTheme"
import { arenas } from "../../src/game/systems/Arena/ArenaPresets"
import { ArenaGeometry } from "../../src/game/systems/Arena/ArenaGeometry"
import { compose } from "../../src/game/systems/Arena/ArenaComposition"
import { readFileSync } from "node:fs"
import sharp from "sharp"

for (const theme of themes)
    for (const role of roles) {
        const spec = theme.interactives[role]
        it(`${theme.id}: rejects missing ${role} and each incomplete clip`, () => {
            const set = structuredClone(theme.interactives)
            Reflect.deleteProperty(set, role)
            const error = new RegExp(`${theme.id}.*${role}`)
            expect(() => validateInteractives(theme.id, set, () => true)).toThrow(error)
            for (const frame of new Set([spec.base, ...spec.active, ...spec.idle])) {
                expect(() => validatePieces(theme, (key) => key !== frame)).toThrow(frame)
            }
            for (const invalid of [{ idle: [] }, { active: ["wrong"] }, { size: -1 }, { pivot: { x: NaN, y: 0 } }]) {
                const broken = { ...theme.interactives, [role]: { ...spec, ...invalid } }
                expect(() => validateInteractives(theme.id, broken, () => true)).toThrow(error)
            }
        })
        it.each(arenas)(`${theme.id} ${role} on $cols columns: matches interaction bounds`, (def) => {
            const area = new ArenaGeometry(def)
            const plan = compose(area, { theme: theme.id, seed: 73 })
            const p = plan.pieces.filter((item) => item.frame === spec.base)
            expect(p).toHaveLength(1)
            const [{ x, y, w, h }] = p
            expect(w).toBe(spec.size)
            expect(h).toBe(spec.size)
            expect(x + w <= area.bounds.left + 0.001 || x >= area.bounds.right - 0.001).toBe(true)
            if (role !== "chest") {
                expect(x + w / 2).toBeCloseTo(plan.anchors[role].x)
                expect(y + h / 2).toBeCloseTo(plan.anchors[role].y)
            } else expect(y + h).toBeLessThan(area.bounds.top)
        })
    }
it("ships distinct bases, gestures and lid silhouettes for every theme", async () => {
    const images = new Set<string>()
    for (const theme of themes) {
        const file = `public/assets/arenas/${theme.id}`
        const { frames } = JSON.parse(readFileSync(file + ".json", "utf8"))
        validatePieces(theme, (key, size) => !!frames[key] && (!size || (frames[key].frame.w === size * 2 && frames[key].frame.h === size * 2)))
        expect(Object.keys(frames).filter(key => /^(shop|tavern|chest)-/.test(key))).toHaveLength(33)
        const { data: pixels, info } = await sharp(file + ".png")
            .ensureAlpha()
            .raw()
            .toBuffer({ resolveWithObject: true })
        expect(Math.max(info.width, info.height)).toBeLessThanOrEqual(2048)
        for (const role of roles) {
            const p = theme.interactives[role]
            for (const name of new Set([p.base, ...p.idle, ...p.active])) {
                const { x, y, w, h } = frames[name].frame
                const alpha = (i: number, j: number) => pixels[4 * ((j + y) * info.width + i + x) + 3]
                let visible = false,
                    transparent = false
                for (let j = 0; j < h; j++)
                    for (let i = 0; i < w; i++) {
                        visible ||= alpha(i, j) > 0
                        transparent ||= alpha(i, j) === 0
                    }
                expect(visible && transparent, `${theme.id}/${name}`).toBe(true)
                const edge = Array.from({ length: w }, (_, i) => alpha(i, -1) | alpha(i, h) | alpha(-1, i) | alpha(w, i))
                expect(
                    edge.every((value) => value === 0),
                    `${theme.id}/${name} padding`,
                ).toBe(true)
            }
            for (const name of [p.base, p.idle[0], p.active.at(-1)!]) {
                const { x, y, w, h } = frames[name].frame
                const data = await sharp(file + ".png")
                    .extract({ left: x, top: y, width: w, height: h })
                    .raw()
                    .toBuffer()
                images.add(data.toString("base64"))
            }
        }
    }
    expect(images.size).toBe(themes.length * roles.length * 3)
})
