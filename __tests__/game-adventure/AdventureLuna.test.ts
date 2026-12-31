import { expect, it } from "vitest"
import { setup } from "../support/lunaArena"
import { AdventureEquipment, projectStats } from "../../src/game/systems/Adventure/Economy/AdventureEquipment"
import { AdventureLoot } from "../../src/game/systems/Adventure/Economy/AdventureLoot"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { characterDetails, abilityRing } from "../../src/game/systems/Adventure/AdventureCharacterPresentation"
import { initialStance } from "../../src/game/systems/Adventure/Heroes/AdventureA10"
import { AdventureParty } from "../../src/game/systems/Adventure/Party/AdventureParty"
it.each([true, false])("allows stance changes for the owner outside combat (companion: %s)", (npc) => {
    const { u, scene } = setup("back")
    const p = { unit: npc ? { id: "other", name: "melo" } : u, encounter: { playerId: "host" } }
    if (npc) u.id = "npc:1"
    const party = Object.assign(Object.create(AdventureParty.prototype), {
        game: scene,
        people: [p],
        economy: {},
        npc: new Map(npc ? [[1, { unit: u, owner: "host" }]] : []),
    })
    if (npc) expect(party.changeStance({ ...p, encounter: { playerId: "guest" } }, u.id)).toBe(false)
    for (const key of ["attacking", "frozen", "casting"] as const) {
        u[key] = true
        expect(party.changeStance(p, u.id)).toBe(false)
        u[key] = false
    }
    for (const stance of ["front", "middle", "back"]) {
        expect(party.changeStance(p, u.id)).toBe(true)
        expect(u.stance).toBe(stance)
    }
})
it("changes gear and stance without free health or passive mana", () => {
    const { u } = setup("back")
    expect(initialStance(u.name)).toBe("back")
    const gear = new AdventureEquipment(new AdventureLoot({ theme: "dark-dungeon", size: "small", floor: 1, seed: 5 }, ItemRegistry))
    u.health = u.maxHealth * 0.4
    u.gainMana(5)
    for (const stance of ["front", "middle", "back"] as const) {
        u.stance = stance
        gear.rebuild(u)
        expect(u.health / u.maxHealth).toBeCloseTo(0.4)
        const details = characterDetails(u)
        expect(details.passive).toBe(stance === "middle")
        if (stance === "middle") {
            expect(u.maxMana).toBe(0)
            expect(projectStats(u, [], {}).maxMana).toBe(0)
            expect(abilityRing(details, u.mana, u.maxMana).state).toBe("Passiva")
        }
    }
    expect(u.mana).toBe(0)
    expect(u.manaLocked).toBe(false)
})
