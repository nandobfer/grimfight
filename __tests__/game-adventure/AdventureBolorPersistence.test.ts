import { expect, it } from "vitest"
import { setup } from "../support/bolor"
import { validSpores } from "../../src/game/creature/classes/BolorSpores"
import type { Creature } from "../../src/game/creature/Creature"
it("restaura identidades duas vezes sem som, rejeita duplicação e permite colheita global na Aventura", async () => {
    await import("../../src/game/scenes/Game")
    const { pendingCombat, resumeCombat } = await import("../../src/game/systems/Adventure/Expedition/AdventurePendingCombat")
    const { AdventureController } = await import("../../src/game/systems/Adventure/AdventureController")
    const { AdventureEncounter } = await import("../../src/game/systems/Adventure/AdventureEncounter")
    const { a, z, ids } = setup()
    z.landAttack()
    const saved = JSON.parse(JSON.stringify(pendingCombat(a, ids, 0)))
    const entries = saved.spores
    const fresh = setup()
    const units = new Map<string, Creature>([["z", fresh.z]])
    expect(validSpores(entries, (id) => units.has(id))).toBe(true)
    expect(validSpores(entries, () => false)).toBe(false)
    expect(validSpores([...entries, ...entries], () => true)).toBe(false)
    expect(validSpores([{ target: "z", count: 1.2 }], () => true)).toBe(false)
    resumeCombat(fresh.a, saved, units)
    resumeCombat(fresh.a, { ...saved, spores: undefined }, units)
    expect(fresh.spores()).toEqual([])
    resumeCombat(fresh.a, saved, units)
    resumeCombat(fresh.a, saved, units)
    expect(fresh.spores()).toEqual(entries)
    expect(fresh.emit).not.toHaveBeenCalled()
    fresh.a.target = undefined
    fresh.z.x = 10000
    fresh.z.visible = false
    const control = new AdventureController(fresh.a, new AdventureEncounter("e", "p"), [])
    fresh.a.control = control
    expect(control.canCast()).toBe(true)
    const hp = fresh.z.health
    fresh.a.gainMana(fresh.a.maxMana)
    expect(fresh.z.health).toBeLessThan(hp)
    expect(control.canCast()).toBe(false)
    expect(pendingCombat(fresh.a, fresh.ids, 0).spores).toEqual([])
})
