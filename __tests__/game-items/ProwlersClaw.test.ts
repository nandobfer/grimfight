import { EventEmitter } from "node:events"
import { describe, expect, it, vi } from "vitest"

vi.mock("phaser", async () => (await import("./phaserDeepMock")).createDeepPhaserMock())
vi.hoisted(async () => {
    const { createDeepPhaserMock } = await import("./phaserDeepMock")
    vi.stubGlobal("Phaser", createDeepPhaserMock().default)
})

import "../../src/game/systems/Items/ItemRegistry"
import { ProwlersClaw } from "../../src/game/systems/Items/artifact/ProwlersClaw"
import { ResourceScopes } from "../../src/game/tools/ResourceScopes"
import { CreatureGroup } from "../../src/game/creature/CreatureGroup"
import { CreatureAttributes } from "../../src/game/creature/components/CreatureAttributes"
import { Creature } from "../../src/game/creature/Creature"
import type { Game } from "../../src/game/scenes/Game"

function enemy(health: number, maxHealth: number, x: number) {
    return Object.assign(new EventEmitter(), {
        health, maxHealth, x, y: 0, active: true, canBeTargeted: true,
        randomPointAround: () => ({ x, y: 0 }),
        takeDamage: vi.fn(function (this: { health: number }, damage: number) { this.health -= damage }),
    })
}

function fight(baseAD = 80) {
    const scene = { state: "fighting", events: new EventEmitter() }
    const victim = enemy(0, 500, 10)
    const current = enemy(100, 200, 20)
    const wounded = enemy(200, 1000, 800)
    const lowHP = enemy(80, 200, 30)
    const units = [victim, current, wounded, lowHP]
    const summons: typeof units = []
    const team = {
        getChildren: (includeSummons: boolean, activeOnly: boolean) =>
            (includeSummons ? units.concat(summons) : units).filter(unit => !activeOnly || unit.active),
        getLowestHealth: CreatureGroup.prototype.getLowestHealth,
        contains: (unit: typeof victim) => units.includes(unit),
        minions: { contains: (unit: typeof victim) => summons.includes(unit) },
    }
    const jumps: { x: number; land: () => void; stopped: boolean }[] = []
    const holder = Object.assign(new EventEmitter(), {
        scene, active: true, health: 500, target: current, attackDamage: baseAD, critDamageMultiplier: 1.5,
        resourceScopes: new ResourceScopes(), getEnemyTeam: () => team,
        x: 0, y: 0,
        pounceToTarget(target: typeof victim, complete: () => void) {
            const jump = { x: target.x, stopped: false, land: () => {
                if (!jump.stopped) this.x = jump.x
                complete()
            } }
            jumps.push(jump)
            return () => { jump.stopped = true }
        },
        calculateDamage: vi.fn((ad: number) => ({ value: ad * 1.5, crit: true })), onHit: vi.fn(),
    })
    const creature = holder as unknown as Creature
    const attributes = new CreatureAttributes(creature)
    Object.defineProperty(holder, "attackDamage", {
        get: () => attributes.damage.effective,
        set: (value: number) => attributes.damage.reset(value),
    })
    Object.assign(holder, { addStatPercent: attributes.addPercent.bind(attributes), addStatValue: attributes.addValue.bind(attributes) })
    const item = new ProwlersClaw(scene as unknown as Game, undefined, true)
    function refresh() {
        holder.attackDamage = baseAD
        holder.critDamageMultiplier = 1.5
        item.reapply(creature)
    }
    refresh()
    const kill = () => holder.emit("kill", victim)
    return { holder, victim, current, lowHP, wounded, units, summons, jumps, scene, refresh, kill, remove: () => item.removeFrom(creature) }
}

describe("Prowler's Claw", () => {
    it("discards both the running and queued strikes on freeze", () => {
        const { holder, kill, jumps } = fight()
        kill()
        kill()
        Object.assign(holder, { frozen: true })
        holder.emit("frozen")
        expect(jumps[0].stopped).toBe(true)
        Object.assign(holder, { frozen: false })
        jumps[0].land()
        expect(holder.onHit).not.toHaveBeenCalled()
        expect(jumps).toHaveLength(1)
        kill()
        expect(jumps).toHaveLength(2)
    })

    it.each([[80, 104], [200, 260]])("scales AD from %i to %i and adds crit damage once per refresh", (base, expected) => {
        const { holder, refresh, kill, jumps } = fight(base)
        refresh()
        refresh()
        expect(holder.attackDamage).toBe(expected)
        expect(holder.critDamageMultiplier).toBeCloseTo(1.85)
        kill()
        expect(jumps).toHaveLength(1)
    })

    it("jumps to the lowest health fraction and hits that enemy once with landing AD even after retargeting", () => {
        const { holder, wounded, current, lowHP, jumps, kill } = fight()
        kill()
        expect(jumps[0].x).toBe(wounded.x)
        expect(holder.onHit).not.toHaveBeenCalled()
        expect(wounded.health).toBe(200)
        holder.target = lowHP
        holder.attackDamage = 120
        jumps[0].land()
        jumps[0].land()
        expect(holder.calculateDamage).toHaveBeenCalledWith(120)
        expect(wounded.takeDamage).toHaveBeenCalledWith(180, holder, "normal", true, true, "Prowler's Claw")
        expect(wounded.health).toBe(20)
        expect(holder.onHit).toHaveBeenCalledExactlyOnceWith(wounded)
        expect(current.takeDamage).not.toHaveBeenCalled()
        expect(lowHP.takeDamage).not.toHaveBeenCalled()
    })

    it.each([-85, 85])("tracks a walking target with offset %i and keeps the holder inside the right wall", offset => {
        const { wounded, holder, scene, kill } = fight()
        // The scaled, offset body extends 20px to the right: x=900 is the last legal landing.
        const arenaBounds = { left: 0, top: -100, right: 920, bottom: 100 }
        Object.assign(scene, { arenaBounds })
        const tweens: { x: number; onUpdate?: (t: unknown, unit: unknown, key: string, value: number) => void; onComplete: () => void }[] = []
        Object.assign(scene, { tweens: {
            add(config: typeof tweens[number]) {
                tweens.push(config)
                return { stop: vi.fn() }
            },
            remove: vi.fn(),
        } })
        Object.assign(holder, {
            pounceToTarget: Creature.prototype.pounceToTarget,
            markMovedOutsidePhysics: vi.fn(),
            width: 64, height: 64, originX: 0.5, originY: 0.75, scaleX: 2, scaleY: 2,
            body: {
                sourceWidth: 30, sourceHeight: 30, offset: { x: 12, y: 20 },
                reset: (x: number, y: number) => Object.assign(holder, { x, y }),
            },
        })
        const move = vi.fn()
        holder.on("move", move)
        wounded.randomPointAround = () => ({ x: wounded.x + offset, y: wounded.y })
        kill()
        const tween = tweens[0]
        expect(tween.x).toBeLessThan(900)
        for (let frame = 1; frame <= 12; frame++) {
            wounded.x += 2
            holder.x = tween.x * frame / 12
            tween.onUpdate?.(tween, holder, "x", holder.x)
            expect(holder.x).toBeGreaterThan(tween.x * frame / 12)
            expect(holder.x).toBeLessThanOrEqual(900)
            expect(wounded.health).toBe(200)
        }
        tween.onComplete()
        expect(tweens).toHaveLength(1)
        expect(holder.x).toBe(offset > 0 ? 900 : wounded.x + offset)
        expect(move).toHaveBeenCalledExactlyOnceWith(holder, holder.x, holder.y)
        expect(wounded.takeDamage).toHaveBeenCalledOnce()
        expect(holder.onHit).toHaveBeenCalledExactlyOnceWith(wounded)
    })

    it.each(["parallel walk", "approaching wall", "growth in flight", "growth just before reset"])("lands in contact at the right wall: %s", scenario => {
        const { wounded, holder, scene, kill } = fight()
        const arenaBounds = { left: 0, top: 0, right: 900, bottom: 600 }
        type Jump = {
            x: number; y: number
            onUpdate: (tween: unknown, unit: unknown, key: string, value: number) => void
            onComplete: () => void
        }
        const jumps: Jump[] = []
        Object.assign(scene, { arenaBounds, tweens: {
            add(config: Jump) {
                jumps.push(config)
                return { stop: vi.fn() }
            },
            remove: vi.fn(),
        } })
        const growing = scenario.startsWith("growth")
        const initialScale = growing ? 1 : 1.5
        const unit = Object.assign(holder, {
            pounceToTarget: Creature.prototype.pounceToTarget,
            markMovedOutsidePhysics: vi.fn(),
            width: 64, height: 64, originX: 0.5, originY: 0.5, scaleX: initialScale, scaleY: initialScale,
            body: { reset: (x: number, y: number) => Object.assign(holder, { x, y }) },
        })
        const edges: number[] = []
        holder.on("move", () => edges.push(holder.x + 32 * unit.scaleX))
        wounded.x = growing ? 800 : scenario === "approaching wall" ? 836 : arenaBounds.right - 32
        wounded.y = 300
        wounded.randomPointAround = () => growing ? { x: wounded.x + 68, y: wounded.y } : { x: wounded.x, y: wounded.y - 90 }
        holder.x = 100
        holder.y = 200
        kill()
        const jump = jumps[0]
        const start = { x: holder.x, y: holder.y }
        for (const progress of [0.25, 0.5, 0.75, 0.99, 1]) {
            if (scenario === "parallel walk") wounded.y = 300 + 24 * progress
            if (scenario === "approaching wall") wounded.x = 836 + 24 * progress
            if (scenario === "growth in flight" && progress === 0.5) unit.scaleX = unit.scaleY = 1.5
            for (const key of ["x", "y"] as const) {
                holder[key] = start[key] + (jump[key] - start[key]) * progress
                jump.onUpdate(jump, holder, key, holder[key])
            }
            expect(wounded.takeDamage).not.toHaveBeenCalled()
            if (scenario === "parallel walk" && progress === 0.99) expect(Math.hypot(holder.x - 852, holder.y - wounded.y)).toBeLessThan(10)
            if (scenario === "growth in flight") expect(holder.x + 32 * unit.scaleX).toBeLessThanOrEqual(arenaBounds.right)
            if (scenario === "approaching wall") {
                expect(jump.y).toBe(wounded.y - 90)
                if (progress === 0.99) expect(wounded.y - holder.y).toBeLessThan(90)
            }
        }
        const last = { x: holder.x, y: holder.y }
        if (scenario === "growth just before reset") unit.scaleX = unit.scaleY = 1.5
        jump.onComplete()
        expect(edges).toEqual([arenaBounds.right])
        if (scenario !== "growth just before reset") expect(holder.x).toBeCloseTo(last.x)
        expect(holder.y).toBeCloseTo(last.y)
        if (scenario !== "approaching wall") expect(holder.y).toBe(wounded.y)
        expect(wounded.health).toBeLessThan(200)
        expect(wounded.takeDamage).toHaveBeenCalledOnce()
        expect(holder.onHit).toHaveBeenCalledExactlyOnceWith(wounded)
    })

    it("serializes overlapping kills and removes a cancelled jump before starting the next", () => {
        const { wounded, holder, jumps, kill, lowHP, current } = fight()
        kill()
        current.health = 0
        holder.emit("kill", current)
        expect(jumps).toHaveLength(1)
        wounded.health = 0
        wounded.emit("died")
        holder.emit("kill", wounded)
        expect(jumps[0].stopped).toBe(true)
        expect(jumps).toHaveLength(2)
        jumps[1].land()
        jumps[0].land()
        expect(holder.x).toBe(lowHP.x)
        expect(holder.onHit).toHaveBeenCalledExactlyOnceWith(lowHP)
    })

    it("includes summons, skips invalid enemies and resolves ties in group order", () => {
        const { wounded, summons, units, jumps, kill, victim } = fight()
        victim.health = 1
        wounded.canBeTargeted = false
        units.push(Object.assign(enemy(1, 500, 35), { active: false }), enemy(1, -1, 40))
        const first = enemy(10, 100, 60)
        summons.push(first, enemy(20, 200, 70))
        kill()
        expect(jumps[0].x).toBe(first.x)
        jumps[0].land()
        expect(first.takeDamage).toHaveBeenCalledOnce()
    })

    it("does not jump without a valid enemy or outside combat", () => {
        const { scene, units, jumps, kill } = fight()
        scene.state = "idle"
        kill()
        scene.state = "fighting"
        units.forEach(unit => unit.canBeTargeted = false)
        kill()
        units.length = 0
        kill()
        expect(jumps).toHaveLength(0)
    })

    const interruptions: Record<string, (f: ReturnType<typeof fight>) => void> = {
        death: f => { f.wounded.health = 0 },
        revivedTarget: f => { f.wounded.emit("died") },
        revivedHolder: f => { f.holder.emit("died") },
        nextRound: f => { f.scene.events.emit("gamestate", "idle") },
        inactive: f => { f.wounded.active = false },
        untargetable: f => { f.wounded.canBeTargeted = false },
        removed: f => { f.units.splice(f.units.indexOf(f.wounded), 1) },
        holderDeath: f => { f.holder.health = 0 },
        roundEnd: f => { f.scene.state = "idle" },
        unequip: f => f.remove(),
        refresh: f => f.refresh(),
    }
    it.each(Object.keys(interruptions))("cancels without redirecting on %s", reason => {
        const f = fight()
        f.kill()
        interruptions[reason](f)
        f.jumps[0].land()
        expect(f.holder.calculateDamage).not.toHaveBeenCalled()
        expect(f.holder.onHit).not.toHaveBeenCalled()
        expect(f.jumps).toHaveLength(1)
        expect(f.wounded.listenerCount("died")).toBe(0)
        expect(f.scene.events.listenerCount("gamestate")).toBe(0)
    })

    it("allows a lethal impact to trigger a new jump without repeating the first", () => {
        const { holder, wounded, lowHP, jumps, kill } = fight(200)
        wounded.takeDamage.mockImplementationOnce(damage => {
            wounded.health -= damage
            if (wounded.health <= 0) holder.emit("kill", wounded)
        })
        kill()
        jumps[0].land()
        jumps[0].land()
        expect(jumps).toHaveLength(2)
        expect(lowHP.health).toBe(80)
        jumps[1].land()
        expect(lowHP.health).toBeLessThan(80)
        expect(holder.onHit.mock.calls.map(([target]) => target.x)).toEqual([wounded.x, lowHP.x])
    })
})
