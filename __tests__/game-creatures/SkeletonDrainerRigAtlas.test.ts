import "../support/skeletonRuntime"
import { afterEach, describe, expect, it, vi } from "vitest"
import "../../src/game/scenes/Game"
import { Necromancer } from "../../src/game/creature/classes/Necromancer"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { SkeletonDrainer } from "../../src/game/creature/monsters/SkeletonDrainer"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { rigAtlasMigration } from "../../src/game/creature/visual/CreatureVisualMigration"
import { LPC_SPELLCASTER_ATTACK } from "../../src/game/creature/visual/LpcSpellcasterLayout"
import { SpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { Deathbolt } from "../../src/game/objects/Projectile/Deathbolt"
import { Dot } from "../../src/game/objects/StatusEffect/Dot"
import { VitalDrainChannel } from "../../src/game/fx/VitalDrainChannel"
import { Summon } from "../../src/game/systems/Summon"
import { RNG } from "../../src/game/tools/RNG"
import { EventBus } from "../../src/game/tools/EventBus"
import { createCombatArena } from "../support/combatArena"
import type { FakeAnimationManager } from "../support/fakeAnimationManager"

const name = "skeleton_drainer"
const registered = CreatureVisualRegistry.get(name)!
afterEach(() => {
    EventBus.emit("gamestate", "idle")
    vi.restoreAllMocks()
    CreatureVisualRegistry.register(name, registered)
})

describe.each(rigAtlasMigration(name) ? ["atlas", "legacy"] : ["legacy"])("Life Drain (%s)", mode => {
    const legacy = mode === "legacy"
    const loop = `${name}-${legacy ? "idle" : "casting"}-right`
    function setup() {
        // The headless Phaser stub has no Graphics.destroy implementation.
        vi.spyOn(VitalDrainChannel.prototype, "destroy").mockImplementation(() => {})
        if (legacy) CreatureVisualRegistry.register(name, SpritesheetCreatureVisualDefinition.monster(name))
        const arena = createCombatArena()
        const caster = arena.addEnemy(MonsterRegistry.create(name, arena.scene), 200, 140)
        const target = arena.addPlayer(new Necromancer(arena.scene, "zairon-test"), 300, 140)
        caster.target = target
        return { ...arena, caster, target, anims: arena.scene.anims as unknown as FakeAnimationManager }
    }

    it("keeps per-unit gestures independent from seeded loot rolls and boss scale", () => {
        const { caster, scene, anims } = setup()
        const initial = anims.createCalls
        const boss = MonsterRegistry.create(name, scene)
        boss.makeBoss(caster.challengeRating * 4)
        expect(boss.baseScale).toBeGreaterThan(caster.baseScale)
        expect(anims.createCalls).toBe(initial)
        const rng = new RNG(43), control = new RNG(43)
        const pool = ["sword", "rod", "tear", "gloves"]
        const pick = vi.spyOn(Phaser.Math.RND, "weightedPick").mockImplementation(items => rng.pick(items))
        vi.spyOn(Phaser.Math.RND, "pick").mockImplementation(items => rng.pick(items))
        const sequence = [caster, caster, boss, caster, boss].map(unit => [unit.getAttackingAnimation(), RNG.pick(pool)])
        expect(pick).not.toHaveBeenCalled()
        expect(sequence).toEqual([1, 2, 1, 1, 2].map(n => [legacy ? "attacking" : `attacking${n}`, control.pick(pool)]))
    })

    it.each([[0, 0.875], [0.75, 0.125], [0.75, 0.30]])("shows release before recovery and fires once at %s + %s ticks", (elapsed, step) => {
        const { caster, target, lastPlay, anims } = setup()
        const fire = vi.spyOn(Deathbolt.prototype, "fire").mockImplementation(function (this: Deathbolt) { return this })
        Object.assign(caster, { anims: { get: () => undefined, stop: vi.fn() } })
        const play = vi.spyOn(caster, "play")
        const row = LPC_SPELLCASTER_ATTACK
        for (const speed of [0.75, 1.5]) {
            caster.attackSpeed = speed
            caster.startAttack()
            const key = lastPlay(caster)!
            expect(play).toHaveBeenLastCalledWith({ key, frameRate: row.usedFramesPerRow * speed, repeat: 0 }, expect.any(Boolean))
            expect(anims.get(key).frames).toHaveLength(row.usedFramesPerRow)
            caster.startCastingAbility()
            expect(lastPlay(caster)).toBe(key)
            for (let index = 1; index < row.impactFrame; index++) {
                caster.emit("animationupdate", { key }, { index })
                expect(fire).not.toHaveBeenCalled()
            }
            const clip = anims.get(key)
            const tick = 1000 / (row.usedFramesPerRow * speed)
            const release = { name: clip.frames[row.impactFrame - 1].textureFrame }
            const previous = { name: clip.frames[row.impactFrame - 2].textureFrame }
            Object.assign(caster.anims, {
                currentAnim: clip, currentFrame: { frame: previous, index: row.impactFrame - 1, isLast: false },
                accumulator: 0, nextTick: tick, isPlaying: true,
            })
            const sprite = Object.assign(caster as SkeletonDrainer, { frame: previous, setFrame: vi.fn((name: string | number) => {
                Object.assign(caster, { frame: { name } })
            }) })
            // Advance from the preceding pose inside super.preUpdate, before the Drainer decides what to draw.
            const parent: Pick<SkeletonDrainer, "preUpdate"> = Object.getPrototypeOf(SkeletonDrainer.prototype)
            vi.spyOn(parent, "preUpdate").mockImplementationOnce(() => {
                Object.assign(caster.anims, {
                    currentFrame: { frame: release, index: row.impactFrame, isLast: true }, accumulator: tick * elapsed,
                })
                Object.assign(sprite, { frame: release })
                caster.emit("animationupdate", { key }, { index: row.impactFrame })
            })
            sprite.preUpdate(0, tick * (1 + elapsed))
            expect(fire).toHaveBeenCalledOnce()
            expect(sprite.setFrame).not.toHaveBeenCalled()
            expect(sprite.frame.name).toBe(release.name)
            const next = anims.get(loop)
            const channel = { name: next.frames[0].textureFrame }
            const complete = () => {
                caster.emit("animationcomplete", { key })
                Object.assign(caster.anims, { currentAnim: next, currentFrame: { frame: channel, index: 1, ...next.frames[0] } })
                Object.assign(sprite, { frame: channel })
            }
            const crosses = elapsed + step >= 1
            if (crosses) vi.spyOn(parent, "preUpdate").mockImplementationOnce(complete)
            else caster.anims.accumulator = tick * (elapsed + step)
            sprite.preUpdate(0, tick * step)
            expect(lastPlay(caster)).toBe(crosses ? loop : key)
            expect(caster.attacking).toBe(!crosses)
            if (legacy) expect(sprite.setFrame).not.toHaveBeenCalled()
            else expect(sprite.frame.name).toBe(clip.frames[0].textureFrame)
            if (!crosses) vi.spyOn(parent, "preUpdate").mockImplementationOnce(complete)
            sprite.preUpdate(0, tick * 0.2)
            expect(sprite.frame.name).toBe(channel.name)
            expect(fire).toHaveBeenCalledOnce()
            expect(lastPlay(caster)).toBe(loop)
            expect(fire).toHaveBeenCalledWith(target)
            expect(fire.mock.contexts[0]).toMatchObject({ x: caster.x, y: caster.y })
            fire.mockClear()
            for (const effect of target.statusEffects) effect.expire()
        }
    })

    it.each([false, true])("keeps the original live drain when aim is lost (pending shot: %s)", pending => {
        const { caster, target, addPlayer, scene, lastPlay, playAnimation, overlaps } = setup()
        const other = addPlayer(new Necromancer(scene, "replacement"), 100, 140)
        if (pending) caster.startAttack()
        caster.startCastingAbility()
        const drain = [...target.statusEffects].find(effect => effect instanceof Dot)!
        const play = vi.spyOn(caster, "play")
        target.removeFromEnemyTarget(drain.duration)
        expect(caster.target).toBeUndefined()
        caster.update(1, 1)
        expect(caster.target).toBe(other)
        expect(play).not.toHaveBeenCalled()
        if (pending) {
            playAnimation(caster)
            expect(overlaps.some(o => o.projectile instanceof Deathbolt && o.projectile.owner === caster)).toBe(true)
        }
        expect(lastPlay(caster)).toBe(loop)
        expect(target.active).toBe(true)
        expect([...target.statusEffects]).toEqual([drain])
        expect(other.statusEffects.size).toBe(0)
        const before = target.health
        drain.update(1)
        expect(target.health).toBeLessThan(before)
        expect(lastPlay(caster)).toBe(loop)
        drain.expire()
        expect(caster.casting).toBe(false)
    })

    it("delivers Deathbolt through its overlap and removes health only on contact", () => {
        const { caster, target, playAnimation, resolveProjectiles, overlaps } = setup()
        const before = target.health
        caster.startAttack()
        playAnimation(caster)
        expect(overlaps.some(o => o.projectile instanceof Deathbolt && o.projectile.owner === caster)).toBe(true)
        expect(target.health).toBe(before)
        resolveProjectiles()
        expect(target.health).toBeLessThan(before)
        const after = target.health
        resolveProjectiles()
        expect(target.health).toBe(after)
    })

    it("plays the directional loop until the last drain expires and heals the weakest ally", () => {
        const { caster, target, lastPlay, addEnemy, scene } = setup()
        const ally = addEnemy(MonsterRegistry.create("skeleton", scene))
        ally.health = 1
        const heal = vi.spyOn(ally, "heal")
        const damage = vi.spyOn(target, "takeDamage")
        const destroy = VitalDrainChannel.prototype.destroy
        const play = vi.spyOn(caster, "play")
        caster.startCastingAbility()
        expect(lastPlay(caster)).toBe(loop)
        expect(caster).toMatchObject({ moving: false, casting: true, moveLocked: true, attackLocked: true, manaLocked: true })
        caster.castAbility()
        const effects = [...target.statusEffects].filter(effect => effect instanceof Dot)
        expect(effects).toHaveLength(2)
        const before = target.health, injured = ally.health
        effects[0].update(1)
        expect(target.health).toBeLessThan(before)
        expect(ally.health).toBeGreaterThan(injured)
        expect(damage).toHaveBeenCalledOnce()
        expect(heal).toHaveBeenCalledWith(damage.mock.calls[0][0])
        effects[0].expire()
        expect(caster.casting).toBe(true)
        expect(lastPlay(caster)).toBe(loop)
        target.expireStatusEffects()
        expect(destroy).toHaveBeenCalledTimes(2)
        expect(caster).toMatchObject({ casting: false, moveLocked: false, attackLocked: false, manaLocked: false })
        expect(lastPlay(caster)).toBe(`${name}-idle-right`)
        if (legacy) expect(JSON.stringify(play.mock.calls)).not.toContain("-casting-")
    })

    it("releases the pose at the configured duration and detaches a cancelled pending pose", () => {
        const { caster, target, lastPlay } = setup()
        caster.startCastingAbility()
        const drain = [...target.statusEffects].find(effect => effect instanceof Dot)!
        vi.spyOn(target, "takeDamage").mockReturnValue(0)
        drain.update(drain.duration)
        expect(caster.casting).toBe(false)
        expect(lastPlay(caster)).toBe(`${name}-idle-right`)

        caster.attacking = true
        const events = ["animationcomplete", "animationstop", "destroy"]
        const listeners = () => events.map(event => caster.listenerCount(event))
        const before = listeners()
        caster.startCastingAbility()
        expect(listeners()).toEqual(before.map(count => count + 1))
        target.expireStatusEffects()
        expect(listeners()).toEqual(before)
        expect(caster.attackLocked).toBe(false)
    })

    it("shares the animations with both summoners and tints only Zairon's minion", () => {
        const { target, scene, addEnemy, anims } = setup()
        const necro = addEnemy(MonsterRegistry.create("skeleton_necromancer", scene))
        necro.target = target
        const animations = () => [...anims.animations.keys()].filter(key => key.startsWith(`${name}-`))
        const before = animations()
        vi.spyOn(RNG, "weightedPick").mockReturnValue(name)
        const summon = Summon.summon.bind(Summon)
        const calls = vi.spyOn(Summon, "summon").mockImplementation((...args) => Object.assign(summon(...args), { setTint: vi.fn() }))
        target.castAbility()
        necro.castAbility()
        expect(calls.mock.calls.map(([key]) => key)).toEqual([name, name])
        expect(calls.mock.results[0].value.setTint).toHaveBeenCalledWith(0x6645aa)
        expect(calls.mock.results[1].value.setTint).not.toHaveBeenCalled()
        expect(animations()).toEqual(before)
    })
})
