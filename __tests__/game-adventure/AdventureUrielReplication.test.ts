import { solarArena } from "../support/solarArena"
import { expect, it } from "vitest"
import { AdventureUrielEffects } from "../../src/game/systems/Adventure/Multiplayer/AdventureUrielEffects"
import { slamMs } from "../../src/game/creature/classes/UrielRules"
it("reconciles replicated areas by occurrence without simulating them", () => {
    const a = solarArena(),
        b = solarArena()
    a.fill()
    a.tick(slamMs)
    const host = new AdventureUrielEffects([a.hero]),
        guest = new AdventureUrielEffects([b.hero])
    const rows = host.capture()!
    guest.apply(rows)
    guest.sync()
    guest.sync()
    expect(b.sprites).toHaveLength(4)
    expect(b.damage).not.toHaveBeenCalled()
    expect(b.hero.solar.seals).toHaveLength(0)
    rows[0].state.seals[0].radius = NaN
    guest.apply(rows)
    guest.sync()
    expect(b.sprites.every((s) => !s.active)).toBe(true)
    guest.dispose()
})
