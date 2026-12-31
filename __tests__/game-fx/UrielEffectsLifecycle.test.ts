import { solarArena } from "../support/solarArena"
import { expect, it } from "vitest"
it("follows the post-physics pose and reuses both layers until round disposal", () => {
    const { hero, tick, events, sprites } = solarArena()
    tick(10)
    const [heat, wings] = sprites
    events.emit("update", 20, 10)
    hero.setPosition(283, 171).setDepth(341).setScale(1.5)
    events.emit("postupdate")
    expect([heat.x, heat.y, heat.depth, heat.scale]).toEqual([hero.x, hero.y, hero.depth - 2, (hero.radius * 60) / 56])
    expect([wings.x, wings.depth, wings.scale]).toEqual([hero.x, hero.depth + 1, hero.scale / 2])
    for (let i = 0; i < 100; i++) events.emit("postupdate")
    expect(sprites).toHaveLength(2)
    events.emit("gamestate", "idle")
    expect(sprites.every((s) => !s.active)).toBe(true)
    expect(events.listenerCount("postupdate")).toBe(0)
    expect(events.listenerCount("update")).toBe(0)
})
