import { it, expect } from "vitest"
import { ChestAnimation } from "../../src/game/systems/Arena/ChestAnimation"
import { phases } from "../../src/game/systems/Arena/ArenaInteractives"

it("reverses immediately and stays open for the panel or remaining deliveries", () => {
    const lid = new ChestAnimation()
    lid.tick(90, true, false)
    expect(lid.index).toBeGreaterThan(0)
    lid.tick(100, false, false)
    expect(lid.index).toBe(0)
    lid.tick(300, false, true)
    expect(lid.index).toBe(phases - 1)
    lid.land()
    lid.tick(500, false, true)
    expect(lid.index).toBe(phases - 1)
    lid.land()
    lid.tick(50, false, false)
    expect(lid.index).toBe(phases - 1)
    lid.tick(500, true, false)
    expect(lid.index).toBe(phases - 1)
    lid.tick(500, false, false)
    expect(lid.index).toBe(0)
})
