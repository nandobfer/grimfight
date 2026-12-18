import { it, expect } from "vitest"
import { arenas } from "../../src/game/systems/Arena/ArenaPresets"
import { ArenaGeometry } from "../../src/game/systems/Arena/ArenaGeometry"
import { compose } from "../../src/game/systems/Arena/ArenaComposition"
import { themes } from "../../src/game/systems/Arena/ArenaThemeRegistry"

for (const { id: theme } of themes)
    it.each(arenas)(theme + " covers $name without adjacent duplicates", (def) => {
        const a = new ArenaGeometry(def),
            v = { theme, seed: 42 },
            g = a.grid,
            plan = compose(a, v)
        expect(compose(a, v)).toEqual(plan)
        const other = compose(a, { ...v, seed: 1 })
        expect(other.pieces).not.toEqual(plan.pieces)
        expect(other.anchors).toEqual(plan.anchors)
        const floor = plan.pieces.filter((p) => p.frame.startsWith("stone"))
        for (let y = 0; y < g.rows; y++)
            for (let x = 0; x < g.cols; x++) {
                const at = (i: number, j: number) =>
                    floor.find((p) => Math.abs(p.x - g.left - i * g.cellW) < 0.001 && Math.abs(p.y - g.top - j * g.cellH) < 0.001)
                const stone = at(x, y)!
                expect(stone.w).toBe(g.cellW)
                expect(stone.h).toBe(g.cellH)
                expect([at(x - 1, y)?.frame, at(x, y - 1)?.frame]).not.toContain(stone.frame)
            }
    })
