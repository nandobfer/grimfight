import { it, expect } from "vitest"
import { arenas, classic } from "../../src/game/systems/Arena/ArenaPresets"
import { ArenaGeometry } from "../../src/game/systems/Arena/ArenaGeometry"
import { compose } from "../../src/game/systems/Arena/ArenaComposition"

it.each([1, 2, 5])('fits both chains and the architecture inside the perimeter with %i columns', (cols) => {
    const a = new ArenaGeometry({
        ...classic, cols, cellW: 64, cellH: 64,
        margins: { ...classic.margins, left: 0, right: 0 },
        capacity: { policy: 'fixed', allies: 1, enemies: 1 },
    })
    const plan = compose(a, { theme: 'infernal-throne', seed: 42 })
    const chains = plan.pieces.filter(p => p.frame === 'chain')
    expect(chains).toHaveLength(2)
    expect(chains[0].x + chains[1].x + chains[0].w).toBeCloseTo(2 * a.x)
    for (const p of [...plan.pieces.slice(plan.floorEnd), ...plan.effects]) {
        expect(Math.min(p.w, p.h)).toBeGreaterThan(0)
        expect(p.x, p.frame).toBeGreaterThanOrEqual(a.x - a.width / 2 - .001)
        expect(p.x + p.w, p.frame).toBeLessThanOrEqual(a.x + a.width / 2 + .001)
        expect(p.y, p.frame).toBeGreaterThanOrEqual(a.y - a.height / 2 - .001)
        expect(p.y + p.h, p.frame).toBeLessThanOrEqual(a.y + a.height / 2 + .001)
    }
})

for (const [theme, crown] of [['infernal-throne','throne'],['frozen-cathedral','roseWindow'],['forgotten-forest','forestArch'],['necropolis','mausoleum'],['abyssal-void','shatteredRing'],['dragons-lair','dragonSkull']] as const)
it.each([...arenas, { ...classic, cols: 6, margins: { ...classic.margins, left: 1.5 } }])(theme + " fits the architecture outside $cols columns", (def) => {
    const a = new ArenaGeometry(def),
        b = a.bounds
    const plan = compose(a, { theme, seed: 0 })
    const throne = plan.pieces.find((p) => p.frame === crown)!
    expect(throne.x + throne.w / 2).toBeCloseTo(a.x)
    expect(a.x + plan.anchors.timerBesideThrone + 40).toBeLessThan(throne.x)
    expect(plan.anchors).not.toHaveProperty('torches')
    for (const p of [...plan.pieces.slice(plan.floorEnd), ...plan.effects]) {
        expect(p.x + p.w <= b.left + 0.001 || p.x >= b.right - 0.001 || p.y + p.h <= b.top + 0.001 || p.y >= b.bottom - 0.001, p.frame).toBe(true)
    }
})
