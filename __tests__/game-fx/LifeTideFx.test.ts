import { setup } from "../support/neryssaArena"
import { expect, it } from "vitest"
import { LifeTideImpactFx } from "../../src/game/fx/LifeTideFx"
it("a bolha segue a posição, escala e profundidade pós-física e encerra o ouvinte", () => {
    const { unit, scene, tick, events } = setup()
    const before = events.listenerCount("postupdate")
    const fx = new LifeTideImpactFx(scene, unit, "bubble")
    unit.teleportTo(114, 122)
    unit.setScale(1.4)
    unit.setDepth(6)
    tick()
    expect(fx.x).toBe(unit.x)
    expect(fx.y).toBeCloseTo(unit.y - 16 * unit.scaleY)
    expect(fx.scaleX).toBe(unit.scaleX / 2)
    expect(fx.depth).toBe(unit.depth + 2)
    fx.destroy()
    expect(events.listenerCount("postupdate")).toBe(before)
})
