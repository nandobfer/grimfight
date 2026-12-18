import "../support/skeletonRuntime"
import { readFileSync } from "node:fs"
import { afterEach, describe, expect, it, vi } from "vitest"
import "../../src/game/scenes/Game"
import { Necromancer } from "../../src/game/creature/classes/Necromancer"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import { SkeletonNecromancer } from "../../src/game/creature/monsters/SkeletonNecromancer"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { rigAtlasPaths } from "../../src/game/creature/visual/CreatureVisualMigration"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { SpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { LPC_SPELLCASTER_ATTACK } from "../../src/game/creature/visual/LpcSpellcasterLayout"
import { lpcAttackRowImpactFraction } from "../../src/game/creature/visual/LpcSpritesheetLayout"
import { ExplosivePumpkinFx } from "../../src/game/fx/ExplosivePumpkinFx"
import { Fireball } from "../../src/game/objects/Projectile/Fireball"
import { Summon } from "../../src/game/systems/Summon"
import { EventBus } from "../../src/game/tools/EventBus"
import { RNG } from "../../src/game/tools/RNG"
import { createCombatArena } from "../support/combatArena"
import type { FakeAnimationManager } from "../support/fakeAnimationManager"

const name = "skeleton_pyromancer"
const original = CreatureVisualRegistry.get(name)!
const paths = rigAtlasPaths({ name, kind: "monster", legacy: "lpc" })
const atlas = JSON.parse(readFileSync(`public/assets/${paths.atlasPath}`, "utf8"))

afterEach(() => {
    EventBus.emit("gamestate", "idle")
    vi.restoreAllMocks()
    CreatureVisualRegistry.register(name, original)
})

describe.each(["atlas", "legacy"])("Skeleton Pyromancer (%s)", mode => {
    function setup() {
        // Exercise both visuals even when the migration has been removed from the live catalogue.
        const rig = mode === "atlas"
        CreatureVisualRegistry.register(name, rig ? JsonAtlasCreatureVisualDefinition.monster(name) : SpritesheetCreatureVisualDefinition.monster(name))
        const arena = createCombatArena()
        const { scene } = arena
        const get = scene.cache.json.get.bind(scene.cache.json)
        vi.spyOn(scene.cache.json, "get").mockImplementation(key => rig && key === `${name}-atlas-data` ? atlas : get(key))
        const caster = arena.addEnemy(MonsterRegistry.create(name, scene), 200, 140)
        const target = arena.addPlayer(new Necromancer(scene, "zairon-test"), 300, 160)
        caster.target = target
        return { ...arena, caster, target, anims: scene.anims as unknown as FakeAnimationManager }
    }

    it("keeps per-unit variants, boss scale, depth and the gameplay draw stream independent", () => {
        const { scene, caster, addEnemy, anims } = setup()
        const created = anims.createCalls
        const boss = addEnemy(MonsterRegistry.create(name, scene), caster.x, caster.y)
        boss.makeBoss(caster.challengeRating * 4)
        expect(boss.baseScale).toBeGreaterThan(caster.baseScale)
        expect(anims.createCalls).toBe(created)
        const cell = vi.fn(() => ({ row: 0 }))
        Object.assign(scene.grid, { worldToCell: cell })
        for (const unit of [caster, boss]) {
            unit.setDepth(5)
            unit.updateDepth()
            expect(cell).toHaveBeenLastCalledWith(caster.x, caster.y)
            expect(unit.depth).toBe(0)
        }
        let seed = 44
        const pick = vi.spyOn(Phaser.Math.RND, "weightedPick").mockImplementation(items => {
            seed = (seed * 16807) % 2147483647
            return items[seed % items.length]
        })
        const loot = () => Phaser.Math.RND.weightedPick(["gold", "item", "anvil"])
        const units = [caster, caster, boss, caster, boss]
        const expected = units.map(loot)
        pick.mockClear()
        seed = 44
        const actions: string[] = []
        expect(units.map(unit => { actions.push(unit.getAttackingAnimation()); return loot() })).toEqual(expected)
        expect(pick).toHaveBeenCalledTimes(units.length)
        expect(actions).toEqual(mode === "legacy" ? units.map(() => "attacking") : ["attacking1", "attacking2", "attacking1", "attacking1", "attacking2"])
    })

    it("fires exactly once from the caster at the LPC fraction across attack speeds", () => {
        const { caster, target, anims, lastPlay } = setup()
        const fire = vi.spyOn(Fireball.prototype, "fire").mockImplementation(function (this: Fireball) { return this })
        Object.assign(caster, { anims: { get: () => undefined, stop: vi.fn() } })
        const play = vi.spyOn(caster, "play")
        for (const speed of [0.75, 1.5]) {
            caster.attackSpeed = speed
            caster.startAttack()
            const key = lastPlay(caster)!
            const count = anims.get(key).frames.length
            const impact = 1 + count * lpcAttackRowImpactFraction(LPC_SPELLCASTER_ATTACK)
            expect(play).toHaveBeenLastCalledWith({ key, frameRate: count * speed, repeat: 0 }, expect.any(Boolean))
            for (let index = 1; index <= count; index++) {
                caster.emit("animationupdate", { key }, { index })
                expect(fire).toHaveBeenCalledTimes(index < impact ? 0 : 1)
            }
            caster.emit("animationcomplete", { key })
            caster.emit("animationupdate", { key }, { index: impact })
            expect(fire).toHaveBeenCalledOnce()
            expect(fire).toHaveBeenCalledWith(target)
            expect(fire.mock.contexts[0]).toMatchObject({ x: caster.x, y: caster.y })
            fire.mockClear()
        }
    })

    it("plants the pumpkin immediately but damages only on its own FX callback", () => {
        const { caster, target, flushTimers } = setup()
        const point = new Phaser.Math.Vector2(target.x + 1, target.y)
        vi.spyOn(target, "randomPointAround").mockReturnValue(point)
        const init = vi.spyOn(ExplosivePumpkinFx.prototype, "initAnimation").mockImplementation(() => {})
        const damage = vi.spyOn(target, "takeDamage")
        caster.castAbility()
        expect(caster.casting).toBe(false)
        expect(init).toHaveBeenCalledOnce()
        const pumpkin = init.mock.contexts[0] as ExplosivePumpkinFx
        expect([pumpkin.x, pumpkin.y]).toEqual([point.x, point.y])
        Object.assign(pumpkin, { displayWidth: 64 })
        pumpkin.emit("animationupdate", {}, { index: pumpkin.frameIndexCallback })
        expect(damage).not.toHaveBeenCalled()
        flushTimers()
        flushTimers()
        expect(damage).toHaveBeenCalledOnce()
        expect(damage.mock.calls[0][0]).toBeGreaterThan(0)
        expect(damage.mock.calls[0].slice(1, 3)).toEqual([caster, "fire"])
        expect(damage.mock.calls[0].at(-1)).toBe(caster.abilityName)
        EventBus.emit("gamestate", "idle")
        expect(pumpkin.active).toBe(false)
    })

    it("shares animations across both summons and applies Zairon's tint", () => {
        const { scene, target, addEnemy, anims } = setup()
        expect(Skeleton.weightedList).toContain(name)
        const necro = addEnemy(new SkeletonNecromancer(scene))
        necro.target = target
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
