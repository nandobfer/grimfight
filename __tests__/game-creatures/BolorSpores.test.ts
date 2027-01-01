import { it, expect, vi } from "vitest"
import { setup } from "../support/bolor"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"

it("contrato da colheita: vinte contatos, quatro impactos e uma só cura", () => {
    const { a, z, s, scene, addEnemy, spores, emit } = setup()
    const targets = [z, s, ...Array.from({ length: 3 }, () => addEnemy(MonsterRegistry.create("zombie", scene)))]
    a.attributes.damage.reset(40)
    a.attributes.power.reset(60)
    a.maxHealth = 2000
    a.health = 800
    a.manaLocked = true
    for (const [i, t] of targets.entries()) {
        t.armor = 0
        t.health = 50000
        a.target = t
        for (let j = 0; j < [8, 4, 2, 6, 0][i]; j++) a.landAttack()
    }
    const health = targets.map((t) => t.health)
    const healed = vi.spyOn(a, "heal")
    a.manaLocked = false
    a.gainMana(a.maxMana)
    expect(targets.map((t, i) => health[i] - t.health)).toEqual([280, 140, 70, 210, 0])
    expect(healed).toHaveBeenCalledOnce()
    expect(a.health).toBe(1400)
    expect(emit.mock.calls.filter((c) => c[0] === "sporeHarvest")).toHaveLength(1)
    expect(spores()).toEqual([])
    expect(a.canStartAbility()).toBe(false)
})

it("a cura chega antes da vitória, respeita o teto e elimina os dois últimos", () => {
    const { a, z, s } = setup()
    z.landAttack()
    s.landAttack()
    a.health = a.maxHealth - 1
    z.health = s.health = 1
    z.armor = s.armor = 0
    const hp: number[] = []
    for (const u of [z, s]) u.once("died", () => hp.push(a.health))
    a.gainMana(a.maxMana)
    expect(hp).toEqual([a.maxHealth, a.maxHealth])
})

it("o consumo antecede as reações e preserva uma infecção nova", () => {
    const { a, z, s, spores } = setup()
    a.landAttack()
    z.once("damage-taken", () => s.landAttack())
    a.gainMana(a.maxMana)
    expect(spores()).toEqual([{ target: "s", count: 1 }])
})
