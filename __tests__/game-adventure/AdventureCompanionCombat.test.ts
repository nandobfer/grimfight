import { it, expect, vi } from "vitest"
import { corridor } from "./partyCorridor"
import type { Creature } from "../../src/game/creature/Creature"
it("só ataca e conjura com alvo visível protegido pela formação", () => {
    const { actor, enemy, ai, leader, open } = corridor()
    ai.decide()
    expect(actor.attacks).toBe(0)
    expect(ai.canCast()).toBe(false)
    open()
    ai.decide()
    expect(actor.target).toBe(enemy)
    expect(ai.canCast()).toBe(true)
    enemy.visible = false
    ai.decide()
    expect(actor.target).toBeUndefined()
    enemy.visible = true
    leader.x += 1000
    ai.decide()
    expect(actor.target).toBeUndefined()
    expect(ai.state).toBe("Retornando")
})
it("revalida cobertura no impacto e consome a autorização uma vez", () => {
    const { actor, enemy, ai, open } = corridor()
    open()
    ai.decide()
    const landAttack = vi.fn()
    Object.assign(actor, { attacking: true, landAttack })
    const attempt = () => ai.beginAttack(enemy as unknown as Creature)
    const stale = attempt()
    enemy.visible = false
    stale()
    expect(landAttack).not.toHaveBeenCalled()
    enemy.visible = true
    const live = attempt()
    live()
    live()
    expect(landAttack).toHaveBeenCalledTimes(1)
})
