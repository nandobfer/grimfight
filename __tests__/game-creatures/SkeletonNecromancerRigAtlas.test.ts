import "../support/skeletonRuntime"
import { afterEach, describe, expect, it, vi } from "vitest"
import "../../src/game/scenes/Game"
import { Necromancer } from "../../src/game/creature/classes/Necromancer"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { rigAtlasMigration } from "../../src/game/creature/visual/CreatureVisualMigration"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { LPC_SPELLCASTER_ATTACK } from "../../src/game/creature/visual/LpcSpellcasterLayout"
import { slimeProceduralVisual } from "../../src/game/creature/visual/SlimeProceduralVisual"
import { SpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { Deathbolt } from "../../src/game/objects/Projectile/Deathbolt"
import { Summon } from "../../src/game/systems/Summon"
import { RNG } from "../../src/game/tools/RNG"
import { EventBus } from "../../src/game/tools/EventBus"
import { createCombatArena } from "../support/combatArena"
import type { FakeAnimationManager } from "../support/fakeAnimationManager"

const name = "skeleton_necromancer"
const registered = CreatureVisualRegistry.get(name)!
afterEach(() => {
    EventBus.emit("gamestate", "idle")
    vi.restoreAllMocks()
    CreatureVisualRegistry.register(name, registered)
})

describe.each(["atlas", "legacy"])("Skeleton Necromancer: %s", mode => {
    function encounter() {
        if (mode === "legacy") CreatureVisualRegistry.register(name, SpritesheetCreatureVisualDefinition.monster(name))
        const arena = createCombatArena()
        const caster = arena.addEnemy(MonsterRegistry.create(name, arena.scene), 200, 140)
        const target = arena.addPlayer(new Necromancer(arena.scene, "zairon-test"), 300, 160)
        caster.target = target
        return { ...arena, caster, target, anims: arena.scene.anims as unknown as FakeAnimationManager }
    }

    it("shares the boss animations but not the variant counter or gameplay rolls", () => {
        const { scene, caster, addEnemy, anims } = encounter()
        const atlas = mode === "atlas" && rigAtlasMigration(name)
        expect(CreatureVisualRegistry.get(name)).toBeInstanceOf(atlas ? JsonAtlasCreatureVisualDefinition : SpritesheetCreatureVisualDefinition)
        expect(anims.exists(`${name}-casting-down`)).toBe(Boolean(atlas))
        const created = anims.createCalls
        const boss = addEnemy(MonsterRegistry.create(name, scene), caster.x, caster.y)
        boss.makeBoss(caster.challengeRating * 4)
        expect(boss.baseScale).toBeGreaterThan(caster.baseScale)
        expect(anims.createCalls).toBe(created)
        const rolls = vi.spyOn(Phaser.Math.RND, "weightedPick")
        expect([caster, caster, boss, caster, boss].map(c => c.getAttackingAnimation())).toEqual(["attacking1", "attacking2", "attacking1", "attacking1", "attacking2"])
        expect(rolls).not.toHaveBeenCalled()
    })

    it("keeps attack frames separate from procedural and LPC allies and releases listeners on teardown", () => {
        const { caster, scene, addEnemy, anims } = encounter()
        const lookup = CreatureVisualRegistry.get.bind(CreatureVisualRegistry)
        const slime = slimeProceduralVisual()
        vi.spyOn(CreatureVisualRegistry, "get").mockImplementation(key => key === "slime" ? slime : key === "skeleton_drainer" ? SpritesheetCreatureVisualDefinition.monster(key) : lookup(key))
        for (const key of ["slime", "skeleton_drainer"]) addEnemy(MonsterRegistry.create(key, scene), 140, 220)
        expect(anims.get("slime-idle-down").frames[0].textureKey).toBe(slime.textureKey)
        expect(anims.get("skeleton_drainer-idle-down").frames[0].textureKey).toBe("skeleton_drainer")
        expect(anims.get(`${name}-attacking1-down`).frames.every(frame => frame.textureKey === name)).toBe(true)
        Object.assign(caster, { anims: { get: () => undefined, stop: vi.fn() } })
        caster.startAttack()
        expect(caster.listenerCount("animationupdate")).toBeGreaterThan(0)
        caster.destroy()
        expect(caster.listenerCount("animationupdate")).toBe(0)
        expect(caster.listenerCount("animationcomplete")).toBe(0)
    })

    it("fires a single Deathbolt from the caster on the original tick at either speed", () => {
        const { caster, target, lastPlay, anims } = encounter()
        const fire = vi.spyOn(Deathbolt.prototype, "fire").mockImplementation(function (this: Deathbolt) { return this })
        const row = LPC_SPELLCASTER_ATTACK
        Object.assign(caster, { anims: { get: () => undefined, stop: vi.fn() } })
        const play = vi.spyOn(caster, "play")
        for (const speed of [0.75, 1.5]) {
            caster.attackSpeed = speed
            caster.startAttack()
            const key = lastPlay(caster)!
            expect(play).toHaveBeenLastCalledWith({ key, frameRate: row.usedFramesPerRow * speed, repeat: 0 }, expect.any(Boolean))
            expect(anims.get(key).frames).toHaveLength(row.usedFramesPerRow)
            for (let index = 1; index <= row.usedFramesPerRow; index++) {
                caster.emit("animationupdate", { key }, { index })
                expect(fire).toHaveBeenCalledTimes(index < row.impactFrame ? 0 : 1)
            }
            // A single play must settle before completion even when no next attack is queued.
            const currentAnim = anims.get(key)
            const release = currentAnim.frames[row.impactFrame - 1]
            const setFrame = vi.fn()
            const nextTick = 1000 / (speed * currentAnim.frames.length)
            Object.assign(caster, { setFrame, frame: { name: release.textureFrame } })
            Object.assign(caster.anims, { currentAnim, currentFrame: { ...release, isLast: true }, nextTick, accumulator: nextTick / 4 })
            caster.preUpdate(0, 0)
            expect(setFrame).not.toHaveBeenCalled()
            caster.anims.accumulator = nextTick * .75
            caster.preUpdate(0, 0)
            if (mode === "atlas" && rigAtlasMigration(name)) {
                expect(setFrame).toHaveBeenCalledWith(currentAnim.frames[0].textureFrame)
            } else expect(setFrame).not.toHaveBeenCalled()
            expect(caster.attacking).toBe(true)
            caster.emit("animationcomplete", { key })
            expect(caster.attacking).toBe(false)
            caster.emit("animationupdate", { key }, { index: row.impactFrame })
            expect(fire).toHaveBeenCalledOnce()
            expect(fire).toHaveBeenCalledWith(target)
            expect(fire.mock.contexts[0]).toMatchObject({ x: caster.x, y: caster.y })
            fire.mockClear()
        }
    })

    it("shows the release before recoil when a fast update lands late in the impact tick", () => {
        const { caster, anims, lastPlay } = encounter()
        const fire = vi.spyOn(Deathbolt.prototype, "fire").mockReturnThis()
        const setFrame = vi.fn()
        Object.assign(caster, { setFrame, anims: { get: () => undefined, stop: vi.fn() } })
        caster.startAttack()
        const clip = anims.get(lastPlay(caster)!)
        const index = LPC_SPELLCASTER_ATTACK.impactFrame
        const release = { ...clip.frames[index - 1], index, isLast: true }
        const nextTick = 1000 / (clip.frames.length * caster.getAttackingSpeed())
        Object.assign(caster.anims, { currentAnim: clip, currentFrame: clip.frames[index - 2], nextTick })
        // The stub normally does nothing. Phaser advances and emits the impact inside super.preUpdate.
        const parent = Skeleton.prototype as unknown as { preUpdate(time: number, delta: number): void }
        vi.spyOn(parent, "preUpdate").mockImplementationOnce(() => {
            Object.assign(caster.anims, { currentFrame: release, accumulator: nextTick * .7 })
            Object.assign(caster, { frame: { name: release.textureFrame } })
            caster.emit("animationupdate", clip, release)
        })
        caster.preUpdate(0, 1000 / 60)
        expect(fire).toHaveBeenCalledOnce()
        expect(setFrame).not.toHaveBeenCalled()
        caster.anims.accumulator = nextTick * .9
        caster.preUpdate(1, 1)
        if (mode === "atlas" && rigAtlasMigration(name)) {
            expect(setFrame).toHaveBeenCalledWith(clip.frames[0].textureFrame)
        } else expect(setFrame).not.toHaveBeenCalled()
        caster.emit("animationcomplete", clip)
        expect(caster.attacking).toBe(false)
        expect(fire).toHaveBeenCalledOnce()
    })

    it("summons immediately inside the arena and reuses the first minion's animations", () => {
        const { scene, caster, target, anims } = encounter()
        const roll = vi.spyOn(RNG, "weightedPick").mockReturnValue("skeleton")
        const summon = vi.spyOn(Summon, "summon")
        const { left, top } = scene.arenaBounds
        Object.assign(scene.grid, { worldToCell: () => ({ row: 3 }) })
        vi.spyOn(caster, "randomPointAround").mockReturnValue({ x: left - 100, y: top - 100 })
        caster.castAbility()
        expect(summon).toHaveBeenCalledOnce()
        const created = anims.createCalls
        caster.castAbility()
        expect(roll).toHaveBeenCalledWith(Skeleton.weightedList)
        expect(summon).toHaveBeenCalledTimes(2)
        expect(caster.casting).toBe(false)
        expect(anims.createCalls).toBe(created)
        for (const [i, result] of summon.mock.results.entries()) {
            if (result.type !== "return") throw new Error("Summon must return immediately")
            const minion = result.value
            expect(minion.baseScale).toBe(summon.mock.calls[i][2]?.scale)
            expect(minion.depth).toBe(3)
            expect(minion.master).toBe(caster)
            expect(minion.target).toBe(target)
            expect(caster.team.minions.contains(minion)).toBe(true)
            const bounds = Summon.bodyExtents(minion)
            expect(minion.x).toBeCloseTo(left + bounds.left)
            expect(minion.y).toBeCloseTo(top + bounds.top)
        }
    })
})
