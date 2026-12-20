import { it, expect } from "vitest"
import { corridor } from "./partyCorridor"
import { chooseLeader } from "../../src/game/systems/Adventure/Party/AdventureCompanionBehavior"
it("espera a abertura humana no corredor e invalida a rota imediatamente", () => {
    const { actor, enemy, ai, open, geo } = corridor()
    enemy.active = false
    ai.decide()
    expect(actor.vx).toBe(0)
    expect(geo.doors[0].available()).toBe(true)
    open()
    ai.decide()
    expect(actor.vx).toBeGreaterThan(0)
})
it("interrompe a marcha se perde o líder ou cai", () => {
    const { actor, leader, ai, open } = corridor()
    open()
    leader.active = false
    ai.decide()
    expect(actor.target).toBeUndefined()
    leader.active = true
    actor.health = 0
    ai.decide()
    expect(actor.attacks).toBe(0)
})
it("respeita a conexão do caminho, o desempate e a retomada próxima", () => {
    const { actor, leader, open, nav } = corridor(),
        e = { left: 10, top: 10, right: 10, bottom: 10 }
    const other = { ...leader, x: actor.x - 50 },
        tie = { ...other }
    expect(chooseLeader(actor, leader, leader, [other, tie], nav, e)).toBe(other)
    expect(chooseLeader(actor, leader, undefined, [leader], nav, e)).toBeUndefined()
    open()
    expect(chooseLeader(actor, leader, other, [other, leader], nav, e)).toBe(other)
    leader.x -= 20
    expect(chooseLeader(actor, leader, other, [other, leader], nav, e)).toBe(leader)
})
