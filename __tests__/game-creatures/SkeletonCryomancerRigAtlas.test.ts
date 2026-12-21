import { creatureRig } from "../../src/game/creature/visual/CreatureRigCatalog"
import "../support/skeletonRuntime"
import { afterEach, describe, expect, it, vi } from "vitest"
import "../../src/game/scenes/Game"
import { Necromancer } from "../../src/game/creature/classes/Necromancer"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { SkeletonNecromancer } from "../../src/game/creature/monsters/SkeletonNecromancer"
import { SkeletonCryomancer } from "../../src/game/creature/monsters/SkeletonCryomancer"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { IceShard } from "../../src/game/objects/Projectile/IceShard"
import { Summon } from "../../src/game/systems/Summon"
import { RNG } from "../../src/game/tools/RNG"
import { EventBus } from "../../src/game/tools/EventBus"
import * as damageNumbers from "../../src/game/ui/DamageNumbers"
import { CombatClock } from "../../src/game/systems/CombatClock"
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
        const caster = arena.addEnemy(MonsterRegistry.create(name, arena.scene) as SkeletonCryomancer, 200, 140)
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

    /** Real mana regeneration on the combat clock; the Cryomancer's basic attacks reach their impact. */
    const nevascaArena = () => {
        const arena = arenaForMode()
        const clock = new CombatClock()
        Object.assign(arena.scene, { combatClock: clock })
        const plays = vi.spyOn(arena.caster, "play")
        const step = () => {
            clock.advance(16)
            arena.frame(16)
            if (arena.caster.attacking) arena.playAnimation(arena.caster)
        }
        const untilCast = () => {
            const cast = vi.fn()
            arena.caster.once("cast", cast)
            for (let i = 0; i < 2000 && !cast.mock.calls.length; i++) step()
            expect(cast).toHaveBeenCalledOnce()
        }
        return { ...arena, clock, plays, step, untilCast }
    }

    it("Nevasca plays the casting clip toward the target and hits it once with cold, without shards", () => {
        const { caster, target, scene, plays, step, untilCast } = nevascaArena()
        const hitFx = vi.spyOn(scene, "onHitFx")
        const fire = vi.spyOn(IceShard.prototype, "fire")
        untilCast()
        const shards = fire.mock.calls.length
        const casting = caster.animator.keyFor("casting")
        expect(casting).toContain("casting")
        expect(caster.facing).toBe("right")
        expect(plays).toHaveBeenLastCalledWith(expect.objectContaining({ key: casting, repeat: 0 }))
        expect(scene.anims.exists(casting)).toBe(true)
        const health = target.health
        const text = vi.spyOn(damageNumbers, "showDamageText")
        while (caster.blizzard.active) step()
        expect(fire).toHaveBeenCalledTimes(shards)
        expect(target.health).toBeLessThan(health)
        expect(hitFx.mock.calls.filter(call => call.includes("cold"))).toHaveLength(1)
        expect(text).toHaveBeenCalledWith(scene, target.x, target.y, expect.any(Number), expect.objectContaining({ type: "cold" }))
        expect(target.frozen).toBe(true)
    })

    it("Nevasca keeps its pose and its target while the clip runs, even when the target falls", () => {
        const { caster, target, plays, step, untilCast } = nevascaArena()
        untilCast()
        const casting = caster.animator.keyFor("casting")
        const retarget = vi.spyOn(caster, "newTarget")
        const played = plays.mock.calls.length
        target.takeDamage(target.health * 10, caster, "true", false, false, "test")
        // Until the impact nothing replaces the clip, nor does the Cryomancer look for a new target.
        for (step(); caster.blizzard.active; step()) {
            expect(caster.casting).toBe(true)
            expect(plays).toHaveBeenCalledTimes(played)
            expect(retarget).not.toHaveBeenCalled()
        }
        expect(plays.mock.calls[played - 1][0]).toMatchObject({ key: casting })
        expect(caster.casting).toBe(false)
        EventBus.emit("gamestate", "idle")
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
