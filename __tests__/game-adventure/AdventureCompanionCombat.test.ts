import { it, expect, vi } from "vitest"
import { corridor } from "./partyCorridor"
import type { Creature } from "../../src/game/creature/Creature"
import { training } from "../../src/game/systems/Adventure/AdventureTypes"
import { approachDistance } from "../../src/game/systems/Adventure/AdventureApproach"
import { tile } from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"

it("abandona o ataque, respeita restrições e retoma ao cancelar o aviso", () => {
    const { actor, ai, open, leader, enemy } = corridor()
    open()
    leader.speed = actor.speed * 10
    ai.decide()
    const stop = vi.fn(() => Object.assign(actor, { attacking: false }))
    Object.assign(actor.animator, { stop })
    const landAttack = vi.fn()
    Object.assign(actor, { attacking: true, landAttack })
    const pending = ai.beginAttack(enemy as unknown as Creature)
    const origin = { x: actor.x + 10, y: actor.y }
    ai.warn({ kind: 0, points: [origin], origin, radius: 55, angle: 0, length: 0, remaining: 50, duration: 800 })
    for (const key of ["casting", "frozen", "moveLocked"]) {
        Object.assign(actor, { [key]: true })
        ai.decide()
        expect(actor.vx).toBe(0)
        Object.assign(actor, { [key]: false })
    }
    ai.decide()
    expect(stop).toHaveBeenCalledOnce()
    pending()
    expect(landAttack).not.toHaveBeenCalled()
    expect(actor.vx).toBeCloseTo(-actor.speed * training.speedFactor)
    expect(ai.state).toBe("Esquivando")
    expect(ai.canCast()).toBe(false)
    expect(actor.attacks).toBe(1)
    ai.warn(undefined)
    ai.decide()
    expect(actor.attacks).toBe(2)
    expect(actor.vx).toBe(0)
})

it("ataca de fora e impede perseguição e formação através do aviso", () => {
    const { actor, ai, open, enemy } = corridor()
    open()
    const origin = { x: actor.x + 45, y: actor.y }
    ai.warn({ kind: 0, points: [origin], origin, radius: 32, angle: 0, length: 0, remaining: 1000, duration: 1000 })
    ai.decide()
    expect(actor.attacks).toBe(1)
    actor.calculateAttackRange = () => 1
    for (const active of [true, false]) {
        enemy.active = active
        actor.scene.combatClock.nowMs += 2000
        ai.decide()
        expect(actor.vx).toBe(0)
    }
})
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

const gapStops = (range: number) => ({ melee: approachDistance(range, true, training.approach), ranged: approachDistance(range, false, training.approach) })

it("ataca ao entrar no alcance e continua andando até a parada sem trocar a pose do golpe", () => {
    const { actor, ai, open, enemy } = corridor()
    open()
    const range = actor.calculateAttackRange(),
        stop = gapStops(range).ranged
    actor.x = enemy.x - (stop + range) / 2
    ai.decide()
    expect(ai.state).toBe("Combatendo")
    expect(actor.attacks).toBe(1)
    expect(actor.vx).toBeGreaterThan(0)
    Object.assign(actor, { attacking: true, facing: "up" })
    const walks = actor.animator.walks
    actor.scene.combatClock.nowMs += 200
    ai.decide()
    expect(actor.vx).toBeGreaterThan(0)
    expect(actor.animator.walks).toBe(walks)
    expect(actor.facing).toBe("up")
})

it("assenta antes do alcance, segue atacando se o alvo recua dentro dele e só persegue quando ele sai", () => {
    const { actor, ai, open, enemy } = corridor()
    open()
    const range = actor.calculateAttackRange(),
        stop = gapStops(range).ranged
    actor.x = enemy.x - stop + 4
    ai.decide()
    expect(actor.vx).toBe(0)
    expect(actor.attacks).toBe(1)
    enemy.x = actor.x + (stop + range) / 2
    ai.decide()
    expect(actor.vx).toBe(0)
    expect(actor.attacks).toBe(2)
    enemy.x = actor.x + range + 8
    ai.decide()
    expect(actor.vx).toBeGreaterThan(0)
    expect(actor.attacks).toBe(2)
})

it("o corpo a corpo encosta: segue fechando onde um atirador já pararia", () => {
    const { actor, ai, open, enemy } = corridor()
    open()
    Object.assign(actor, { baseAttackRange: 1, calculateAttackRange: () => tile })
    const stops = gapStops(tile)
    expect(stops.melee).toBeLessThan(stops.ranged)
    actor.x = enemy.x - (stops.melee + stops.ranged) / 2
    ai.decide()
    expect(actor.attacks).toBe(1)
    expect(actor.vx).toBeGreaterThan(0)
    actor.x = enemy.x - stops.melee + 1
    ai.decide()
    expect(actor.vx).toBe(0)
    expect(actor.attacks).toBe(2)
})

it.each(["rooted", "moveLocked"] as const)("preso (%s) dentro do alcance ataca parado", (key) => {
    const { actor, ai, open, enemy } = corridor()
    open()
    const range = actor.calculateAttackRange()
    actor.x = enemy.x - (gapStops(range).ranged + range) / 2
    Object.assign(actor, { [key]: true })
    ai.decide()
    expect(actor.vx).toBe(0)
    expect(actor.attacks).toBe(1)
})

it.each(["rooted", "moveLocked"] as const)("ao fim da trava (%s) com o mesmo alvo no alcance, volta a fechar até a parada", (key) => {
    const { actor, ai, open, enemy } = corridor()
    open()
    const range = actor.calculateAttackRange()
    actor.x = enemy.x - (gapStops(range).ranged + range) / 2
    Object.assign(actor, { [key]: true })
    ai.decide()
    expect(actor.vx).toBe(0)
    Object.assign(actor, { [key]: false })
    actor.scene.combatClock.nowMs += 200
    ai.decide()
    expect(actor.vx).toBeGreaterThan(0)
})
