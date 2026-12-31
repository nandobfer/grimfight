import { it, expect } from "vitest"
import { arena } from "../support/abel"
import { stats } from "../../src/game/systems/Adventure/Economy/AdventureEquipment"

it("o convidado lê os atributos finais sem duplicar Martírio", () => {
    const {a} = arena(), guest = arena().a
    guest.scene.state = "idle"
    a.health = guest.health = 1
    a.empowered = true
    a.baseAbilityPower *= 2
    a.addStatValue("abilityPower",50)
    const packet = JSON.parse(JSON.stringify(a.replica()))
    expect(guest.acceptReplica(packet,true)).toBe(true)
    expect(stats(guest)).toEqual(stats(a))
    expect(guest.shieldGrant(100)).toBe(a.shieldGrant(100))
    expect(guest.empowered).toBe(true)
    expect(guest.presentingCombat).toBe(true)
    expect(guest.acceptReplica({...packet,ap:Infinity},true)).toBe(false)
    expect(guest.acceptReplica(packet,false)).toBe(true)
    expect(guest.empowered).toBe(false)
})
