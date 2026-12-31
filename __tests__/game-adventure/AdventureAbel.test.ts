import { it, expect } from "vitest"
import { arena } from "../support/abel"
import { AdventureHealthPotion as Potion } from "../../src/game/systems/Adventure/Economy/AdventureHealthPotion"
import { projectStats } from "../../src/game/systems/Adventure/Economy/AdventureEquipment"
import { AdventureCompanion } from "../../src/game/systems/Adventure/Party/AdventureCompanion"
import { AdventureEncounter } from "../../src/game/systems/Adventure/AdventureEncounter"
import type { DungeonNavigation } from "../../src/game/systems/Adventure/Dungeon/DungeonNavigation"

it("o companheiro só consagra com alvo elegível e não atravessa a parede na área", () => {
    const {a,b,z,s} = arena()
    const geo = [{x:40,y:-30,width:5,height:60}]
    const ai = new AdventureCompanion(a,new AdventureEncounter("run","p"),{geo} as unknown as DungeonNavigation,0)
    a.control = ai
    ai.leader = b
    const before = s.health
    s.x = 60
    a.target = s
    a.gainMana(a.maxMana)
    expect(a.empowered).toBe(false)
    a.target = z
    a.gainMana(a.maxMana)
    expect(a.empowered).toBe(true)
    a.emit("animationcomplete")
    a.attacking = true
    ai.beginAttack(z)()
    expect(a.empowered).toBe(false)
    expect(s.health).toBe(before)
})

it("aceita a poção cheia e entre lutas, mantendo os atributos projetados", () => {
    const {a} = arena()
    for (const hp of [a.maxHealth, a.maxHealth - 1, 1]) {
        a.health = hp
        const expected = a.shield + a.shieldGrant(Potion.dose(a))
        expect(Potion.consume(a)).toBe("")
        expect(a.shield).toBeCloseTo(expected)
        expect(a.health).toBe(hp)
        expect(projectStats(a, [], {}).abilityPower).toBeCloseTo(a.abilityPower)
    }
    a.active = false
    expect(Potion.consume(a)).toBeTruthy()
})
