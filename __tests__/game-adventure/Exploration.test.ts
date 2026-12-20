import { it, expect, vi } from "vitest"
import { DungeonLayout, world, tile } from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"
import { DungeonGeometry, openingMs } from "../../src/game/systems/Adventure/Dungeon/DungeonGeometry"
import { DungeonNavigation } from "../../src/game/systems/Adventure/Dungeon/DungeonNavigation"
import { DungeonVisibility, fogSize } from "../../src/game/systems/Adventure/Dungeon/DungeonVisibility"
import { DungeonOccupancy } from "../../src/game/systems/Adventure/Dungeon/DungeonOccupancy"
import { DungeonLighting } from "../../src/game/systems/Adventure/Dungeon/DungeonLighting"
import { offset } from "../../src/game/systems/Adventure/Dungeon/DungeonMinimap"
import { AdventureEnemyBehavior } from "../../src/game/systems/Adventure/AdventureEnemyBehavior"
import { AdventureEnemySimulation } from "../../src/game/systems/Adventure/AdventureEnemySimulation"
import { training } from "../../src/game/systems/Adventure/AdventureTypes"
const e = { left: 16, right: 16, top: 24, bottom: 8 },
    a = world({ x: 2, y: 2 }),
    b = world({ x: 5, y: 2 })
it("porta libera visão, memória e rota no mesmo passo", () => {
    const m = new DungeonLayout(30, 6, 1)
    m.carve(1, 2, 27, 1)
    m.doors.push({ id: 0, x: 3 * tile, y: 2 * tile, width: tile, height: tile, gate: false })
    const geo = new DungeonGeometry(m),
        nav = new DungeonNavigation(geo),
        v = new DungeonVisibility(geo),
        k = nav.cell(b)
    geo.doors[0].activate()
    geo.tick(openingMs - 1, vi.fn())
    v.update(a)
    expect(v.visible[k - 2]).toBe(1)
    expect(v.explored[k]).toBe(0)
    expect(v.sees(a, b)).toBe(false)
    const route = nav.route(a, b, e)
    expect(route.reached).toBe(false)
    geo.tick(1, vi.fn())
    v.update(a)
    expect(v.visible[k]).toBe(1)
    expect(v.sees(a, b)).toBe(true)
    expect(nav.route(a, b, e).reached).toBe(true)
    expect(nav.route(a, { x: -1, y: b.y }, e).reached).toBe(false)
    expect(nav.route(a, { x: b.x, y: 2 * tile + 1 }, e).reached).toBe(false)
    expect(geo.revision).not.toBe(route.revision)
    expect(nav.route(a, b, { ...e, top: tile }).reached).toBe(false)
    v.update(world({ x: 24, y: 2 }))
    expect(v.visible[k]).toBe(0)
    expect(v.explored[k]).toBe(1)
    expect(new DungeonVisibility(geo).explored[k]).toBe(0)
})
it("contorna parede sem revelar o canto diagonal", () => {
    const m = new DungeonLayout(9, 6, 1)
    m.carve(1, 2, 6, 2)
    m.cells[2 * m.width + 3] = 0
    const geo = new DungeonGeometry(m),
        nav = new DungeonNavigation(geo),
        v = new DungeonVisibility(geo)
    expect(nav.clear(a, b, e)).toBe(false)
    expect(nav.route(a, b, e).path.some((p) => p.y > a.y)).toBe(true)
    v.update(a)
    expect(v.visible[3 * m.width + 3]).toBe(0)
    expect(v.sees(a, b)).toBe(false)
})
it("acumula apenas o piso visto na esquina, mesmo sem descobrir o centro da laje", () => {
    const m = new DungeonLayout(8, 6, 1)
    m.carve(1, 1, 6, 4)
    m.cells[2 * m.width + 2] = 0
    const geo = new DungeonGeometry(m),
        v = new DungeonVisibility(geo)
    const k = 2 * m.width + 3
    const first = { x: 96, y: 80 },
        back = { x: 96, y: 104 }
    v.update(first)
    expect(v.visible[k]).toBe(0)
    expect(v.explored[k]).toBe(1)
    expect(v.changes).toContain(k)
    v.update(back)
    for (let row = 0; row < fogSize; row++) {
        const i = k * fogSize + row
        for (let col = 0; col < fogSize; col++) {
            const p = { x: (3 + (col + 0.5) / fogSize) * tile, y: (2 + (row + 0.5) / fogSize) * tile }
            expect(!!(v.floorView[i] & (1 << col))).toBe(v.sees(back, p))
            expect(!!(v.floorMemory[i] & (1 << col))).toBe(v.sees(first, p) || v.sees(back, p))
        }
    }
    expect(new DungeonVisibility(geo).floorMemory.some(Boolean)).toBe(false)
})
it("memoriza somente a posição observada, readquire e abandona o território", () => {
    const f = new AdventureEnemyBehavior(),
        hero = { ...a }
    expect(f.state).toBe("patrol")
    f.step(0, hero, false, true, true)
    expect(f.state).toBe("pursuit")
    f.step(1, hero, true, false, true)
    expect(f.state).toBe("combat")
    hero.x += tile
    f.step(2, undefined, false, false, true)
    expect(f.last).toEqual(a)
    expect(f.state).toBe("search")
    f.step(3, hero, false, false, true)
    expect(f.last).toEqual(hero)
    f.step(3 + training.memory, undefined, false, false, true)
    expect(f.state).toBe("return")
    f.step(5000, hero, true, false, true)
    expect(f.state).toBe("return")
    f.step(5001, undefined, false, true, true)
    expect(f.state).toBe("patrol")
    f.step(5002, hero, true, false, false)
    expect(f.state).toBe("return")
})
it("suspende e revalida o grupo com histerese sem reconstruir os agentes", () => {
    const g = new AdventureEnemySimulation(),
        actor = { ...a, active: true, health: 13 },
        invalidate = vi.fn()
    g.agents.push({ actor, invalidate } as unknown as (typeof g.agents)[number])
    g.update(a)
    expect(g.band).toBe("near")
    const at = (n: number) => g.update({ x: a.x + n * tile, y: a.y })
    at(training.near + 1)
    expect(g.band).toBe("middle")
    at(training.far)
    at(training.far - 1)
    expect(g.band).toBe("far")
    at(training.near)
    expect(g.band).toBe("near")
    expect(invalidate).toHaveBeenCalledTimes(4)
    expect(actor.health).toBe(13)
})
it("cede passagem na fila e tenta desviar quando não há progresso", () => {
    const o = new DungeonOccupancy(),
        team = {},
        other = { ...a, x: a.x + 20, moving: true, team }
    const u = { ...a, team, scene: { combatProximity: { queryAvoidanceNeighbors: () => [other] } } } as unknown as Parameters<
        typeof o.steer
    >[0]
    expect(o.steer(u, b)).toBe(u)
    o.stalled(a, 0)
    expect(o.stalled(a, 1000)).toBe(true)
    expect(o.steer(u, b)).not.toBe(u)
    expect(o.stalled(b, 2000)).toBe(false)
})
it("limita o recorte aos extremos e centraliza o interior", () => {
    expect(offset(0, 60, 180)).toBe(0)
    expect(offset(60 * tile, 60, 180)).toBe(180)
    expect(offset(30 * tile, 60, 180)).toBe(90)
})
it("sincroniza sem duplicar luz e aceita renderização sem luz", () => {
    const setPosition = vi.fn(),
        lights = { addLight: vi.fn(() => ({ setPosition })), removeLight: vi.fn() }
    for (const scene of [{ lights }, {}]) {
        const light = new DungeonLighting(scene as ConstructorParameters<typeof DungeonLighting>[0])
        light.sync(a)
        light.sync(b)
        light.dispose()
        light.dispose()
    }
    expect(setPosition).toHaveBeenLastCalledWith(b.x, b.y)
    expect(lights.addLight).toHaveBeenCalledOnce()
    expect(lights.removeLight).toHaveBeenCalledOnce()
})
