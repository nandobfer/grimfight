import { creatureRig } from "../../src/game/creature/visual/CreatureRigCatalog"
import "../support/skeletonRuntime"
import { afterEach, describe, expect, it, vi } from "vitest"
import "../../src/game/scenes/Game"
import { Necromancer } from "../../src/game/creature/classes/Necromancer"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { SkeletonNecromancer } from "../../src/game/creature/monsters/SkeletonNecromancer"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { IceShard } from "../../src/game/objects/Projectile/IceShard"
import { Summon } from "../../src/game/systems/Summon"
import { RNG } from "../../src/game/tools/RNG"
import { EventBus } from "../../src/game/tools/EventBus"
import * as damageNumbers from "../../src/game/ui/DamageNumbers"
import { createCombatArena } from "../support/combatArena"
import { observeColdContacts } from "../support/coldContacts"
import { createCreatureScene } from "../support/creatureWorld"
import type { FakeAnimationManager } from "../support/fakeAnimationManager"

const name = "skeleton_cryomancer"
const registered = CreatureVisualRegistry.get(name)!
afterEach(() => {
    EventBus.emit("gamestate", "idle")
    vi.restoreAllMocks()
    CreatureVisualRegistry.register(name, registered)
})

describe("loaded Cryomancer atlas", () => {
    it.each(["missing JSON", "missing animations"])("rejects %s at boot", failure => {
        expect(registered).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        const { scene } = createCreatureScene()
        const get = scene.cache.json.get.bind(scene.cache.json)
        vi.spyOn(scene.cache.json, "get").mockImplementation(key => {
            const data = get(key)
            if (key !== `${name}-atlas-data`) return data
            return failure === "missing JSON" ? undefined : { ...data, animations: undefined }
        })
        expect(() => MonsterRegistry.create(name, scene)).toThrow(/animation metadata not found/)
    })
    it("alternates independently of other copies and gameplay rolls", () => {
        const { scene, anims } = createCreatureScene()
        const a = MonsterRegistry.create(name, scene)
        const created = anims.createCalls
        const b = MonsterRegistry.create(name, scene)
        b.makeBoss(a.challengeRating * 4)
        expect(b.baseScale).toBeGreaterThan(a.baseScale)
        expect(anims.createCalls).toBe(created)
        const rolls = vi.spyOn(Phaser.Math.RND, "weightedPick")
        expect([a, a, b, a, b].map(unit => unit.getAttackingAnimation())).toEqual(["attacking1", "attacking2", "attacking1", "attacking1", "attacking2"])
        expect(rolls).not.toHaveBeenCalled()
    })
})

describe("Cryomancer: atlas", () => {
    const arenaForMode = () => {
        const arena = createCombatArena()
        const caster = arena.addEnemy(MonsterRegistry.create(name, arena.scene), 200, 140)
        const target = arena.addPlayer(new Necromancer(arena.scene, "zairon-test"), 300, 160)
        caster.target = target
        return { ...arena, caster, target }
    }

    it("keeps grid depth tied to the feet position for both normal and boss copies", () => {
        const { scene, caster, addEnemy } = arenaForMode()
        const boss = addEnemy(MonsterRegistry.create(name, scene), caster.x, caster.y)
        boss.makeBoss(caster.challengeRating * 4)
        const cell = vi.fn(() => ({ row: 0 }))
        Object.assign(scene.grid, { worldToCell: cell })
        for (const unit of [caster, boss]) {
            unit.setDepth(5)
            unit.updateDepth()
            expect(cell).toHaveBeenLastCalledWith(caster.x, caster.y)
            expect(unit.depth).toBe(0)
        }
    })

    it("fires once at the spellcast impact for each attack speed", () => {
        const { caster, target, lastPlay, scene } = arenaForMode()
        const fire = vi.spyOn(IceShard.prototype, "fire").mockImplementation(function (this: IceShard) { return this })
        const row = { frameCount: 6, impactFrame: 6 }
        // No sprite-local animations: let CreatureAnimator resolve the shared manager.
        Object.assign(caster, { anims: { get: () => undefined, stop: vi.fn() } })
        const play = vi.spyOn(caster, "play")
        for (const speed of [0.75, 1.5]) {
            caster.attackSpeed = speed
            caster.startAttack()
            const key = lastPlay(caster)!
            expect(play).toHaveBeenLastCalledWith({ key, frameRate: row.frameCount * speed, repeat: 0 }, expect.any(Boolean))
            expect((scene.anims as unknown as FakeAnimationManager).get(key).frames).toHaveLength(row.frameCount)
            for (let index = 1; index <= row.frameCount; index++) {
                caster.emit("animationupdate", { key }, { index })
                expect(fire).toHaveBeenCalledTimes(index < row.impactFrame ? 0 : 1)
            }
            caster.emit("animationcomplete", { key })
            caster.emit("animationupdate", { key }, { index: row.impactFrame })
            expect(fire).toHaveBeenCalledOnce()
            expect(fire).toHaveBeenCalledWith(target)
            expect(fire.mock.contexts[0]).toMatchObject({ x: caster.x, y: caster.y })
            fire.mockClear()
        }
    })

    it("shows a single cold impact when the basic projectile reaches the target", () => {
        const { caster, target, scene, resolveProjectiles } = arenaForMode()
        const expectContacts = observeColdContacts(scene)
        caster.landAttack()
        expectContacts(target, 0)
        resolveProjectiles()
        expectContacts(target, 1)
    })

    it("Frost Barrage launches on the round clock and inflicts visible cold damage on contact", () => {
        const { caster, target, scene, frame, resolveProjectiles } = arenaForMode()
        const expectContacts = observeColdContacts(scene)
        // Keep the two units still; the round clock, projectile lifecycle and damage are real.
        vi.spyOn(caster, "update").mockImplementation(() => {})
        vi.spyOn(target, "update").mockImplementation(() => {})
        const origins = vi.spyOn(caster, "randomPointAround")
        const timers = vi.spyOn(scene, "scheduleRoundCall")
        const fire = vi.spyOn(IceShard.prototype, "fire")
        const text = vi.spyOn(damageNumbers, "showDamageText")
        const damage = vi.fn()
        caster.on("dealt-damage", damage)
        const health = target.health
        caster.castAbility()
        const schedule = timers.mock.calls.map(([delay], i) => {
            const { x, y } = origins.mock.results[i].value as { x: number; y: number }
            return { delay, x, y }
        })
        expect(schedule.length).toBeGreaterThan(0)
        expect(schedule).toHaveLength(origins.mock.calls.length)
        let now = 0
        for (const due of [...new Set(schedule.map(entry => entry.delay))].sort((a, b) => a - b)) {
            expect(due).toBeGreaterThan(now)
            const before = (due - now) / 2
            frame(before)
            expect(fire).toHaveBeenCalledTimes(schedule.filter(entry => entry.delay < due).length)
            frame(due - now - before)
            now = due
            expect(fire).toHaveBeenCalledTimes(schedule.filter(entry => entry.delay <= due).length)
        }
        for (const [i, { x, y }] of schedule.sort((a, b) => a.delay - b.delay).entries()) {
            expect(fire).toHaveBeenNthCalledWith(i + 1, target, x, y)
            const shard = fire.mock.contexts[i] as IceShard
            expect([shard.x, shard.y]).toEqual([x, y])
            const { velocity } = shard.body!
            expect(velocity.x * (target.x - x) + velocity.y * (target.y - y)).toBeGreaterThan(0)
        }
        expect(target.health).toBe(health)
        expectContacts(target, 0)
        const checkContact = () => expectContacts(target, 1)
        caster.on("dealt-damage", checkContact)
        resolveProjectiles()
        caster.off("dealt-damage", checkContact)
        expectContacts(target, 0)
        expect(target.health).toBeLessThan(health)
        expect(damage).toHaveBeenCalledTimes(schedule.length)
        for (const [victim, amount, type, source] of damage.mock.calls) {
            expect(victim).toBe(target)
            expect(amount).toBeGreaterThan(0)
            expect([type, source]).toEqual(["cold", caster.abilityName])
            expect(text).toHaveBeenCalledWith(scene, target.x, target.y, Math.round(amount), expect.objectContaining({ type: "cold" }))
        }
        caster.off("dealt-damage", damage)
    })

    it("Frost Barrage drops pending shards on target loss", () => {
        const { caster, scene, frame } = arenaForMode()
        vi.spyOn(caster, "update").mockImplementation(() => {})
        const initialListeners = EventBus.listenerCount("gamestate")
        const origin = vi.spyOn(caster, "randomPointAround")
        const timers = vi.spyOn(scene, "scheduleRoundCall")
        const fire = vi.spyOn(IceShard.prototype, "fire")
        const destroy = vi.spyOn(IceShard.prototype, "destroy")
        caster.castAbility()
        expect(caster.casting).toBe(false)
        expect(fire).not.toHaveBeenCalled()
        expect(origin.mock.calls.length).toBeGreaterThan(1)
        expect(timers.mock.calls).toHaveLength(origin.mock.calls.length)
        caster.target = undefined
        frame(Math.max(...timers.mock.calls.map(([delay]) => delay)))
        expect(fire).not.toHaveBeenCalled()
        expect(destroy).toHaveBeenCalledTimes(origin.mock.calls.length)
        expect(destroy).toHaveBeenCalledWith(true)
        EventBus.emit("gamestate", "idle")
        expect(EventBus.listenerCount("gamestate")).toBeLessThanOrEqual(initialListeners)
    })

    it("both summoners reuse the same animations, with Zairon's tint on his copy", () => {
        const { scene, target, addEnemy } = arenaForMode()
        const necro = addEnemy(new SkeletonNecromancer(scene))
        necro.target = target
        const anims = scene.anims as unknown as FakeAnimationManager
        // The summoning circle has its own animation, independent of the minion.
        const animations = () => [...anims.animations.values()].filter(anim => anim.key.startsWith(`${name}-`))
        const before = animations()
        vi.spyOn(RNG, "weightedPick").mockReturnValue(name)
        const summon = Summon.summon.bind(Summon)
        const tint = vi.fn()
        const calls = vi.spyOn(Summon, "summon").mockImplementation((...args) => Object.assign(summon(...args), { setTint: tint }))
        target.castAbility()
        necro.castAbility()
        expect(calls.mock.calls.map(([key]) => key)).toEqual([name, name])
        expect(tint).toHaveBeenCalledWith(0x6645aa)
        expect(before.length).toBeGreaterThan(0)
        expect(animations()).toEqual(before)
    })
})
