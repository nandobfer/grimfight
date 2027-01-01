import { solarArena } from "../support/solarArena"
import { expect, it } from "vitest"
import { heatPeriod } from "../../src/game/creature/classes/UrielRules"
import { tile } from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"

it("uses the rendered Adventure position for both entry and exit on pulse frames", () => {
    const { hero, victim, clock, events, sprites } = solarArena()
    Object.assign(hero, { control: { clearLine: () => true } })
    const edge = victim.x - tile * hero.radius
    for (const direction of [1, -1]) {
        const hp = victim.health
        clock.advance(heatPeriod)
        events.emit("update", clock.nowMs, heatPeriod)
        hero.setPosition(edge + direction, victim.y)
        events.emit("postupdate", clock.nowMs, heatPeriod)
        expect([sprites[0].x, sprites[0].y]).toEqual([hero.x, hero.y])
        expect(victim.health < hp).toBe(direction > 0)
    }
})
it("follows the post-physics pose and reuses both layers until round disposal", () => {
    const { hero, tick, events, sprites } = solarArena()
    tick(10)
    const [heat, wings] = sprites
    const initial = wings.alpha
    events.emit("update", 20, 10)
    hero.setPosition(283, 171).setDepth(341).setScale(1.5)
    events.emit("postupdate")
    expect([heat.x, heat.y, heat.depth, heat.scale]).toEqual([hero.x, hero.y, hero.depth - 2, (hero.radius * 60) / 56])
    expect([wings.x, wings.depth, wings.scale]).toEqual([hero.x, hero.depth + 1, hero.scale / 2])
    tick(1)
    expect(wings.alpha).toBeGreaterThan(initial)
    for (let i = 0; i < 100; i++) events.emit("postupdate")
    expect(sprites).toHaveLength(2)
    events.emit("gamestate", "idle")
    expect(sprites.every((s) => !s.active)).toBe(true)
    expect(events.listenerCount("postupdate")).toBe(0)
    expect(events.listenerCount("update")).toBe(0)
})
