import "../support/skeletonRuntime"
import { createRequire } from "node:module"
import { afterEach, describe, expect, it, vi } from "vitest"
import "../../src/game/scenes/Game"
import { Necromancer } from "../../src/game/creature/classes/Necromancer"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { scaledMonsterBaseScale } from "../../src/game/creature/CreatureProfile"
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import { SkeletonNecromancer } from "../../src/game/creature/monsters/SkeletonNecromancer"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { rigAtlasMigration } from "../../src/game/creature/visual/CreatureVisualMigration"
import { rigAtlasVisualOrDefault } from "../../src/game/creature/visual/migratedCreatureVisual"
import { LPC_SPRITESHEET_IMPACT_FRAMES, lpcSpritesheetAnimation } from "../../src/game/creature/visual/LpcSpritesheetLayout"
import { SpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { MagicShieldFx } from "../../src/game/fx/MagicShieldFx"
import { Summon } from "../../src/game/systems/Summon"
import { RNG } from "../../src/game/tools/RNG"
import * as damageNumbers from "../../src/game/ui/DamageNumbers"
import { EventBus } from "../../src/game/tools/EventBus"
import { createCombatArena } from "../support/combatArena"
import { permissive } from "../support/phaserRuntimeStub"
import type { FakeAnimationManager } from "../support/fakeAnimationManager"

const name = "armored_skeleton"
const RandomDataGenerator = createRequire(import.meta.url)("phaser/src/math/random-data-generator/RandomDataGenerator.js") as typeof Phaser.Math.RandomDataGenerator
const registered = CreatureVisualRegistry.get(name)!
afterEach(() => {
    EventBus.emit("gamestate", "idle")
    vi.restoreAllMocks()
    CreatureVisualRegistry.register(name, registered)
})

describe.each(rigAtlasMigration(name) ? ["atlas", "legacy"] : ["legacy"])("Armored Skeleton: %s", mode => {
    function setup() {
        const legacy = new Set(mode === "legacy" ? [name] : [])
        CreatureVisualRegistry.register(name, rigAtlasVisualOrDefault(name, legacy) ?? SpritesheetCreatureVisualDefinition.monster(name))
        const arena = createCombatArena()
        const caster = arena.addEnemy(MonsterRegistry.create(name, arena.scene), 200, 140)
        const target = arena.addPlayer(new Necromancer(arena.scene, "zairon-test"), 240, 140)
        caster.target = target
        return { ...arena, caster, target, anims: arena.scene.anims as unknown as FakeAnimationManager }
    }

    it("applies Magic Shield immediately at the owner's position and releases mana once per break", () => {
        const { caster, scene } = setup()
        const add = vi.fn<(object: Phaser.GameObjects.GameObject) => void>()
        Object.assign(scene, { add: { existing: add } })
        for (const scale of [1, 2]) {
            caster.setScale(scale)
            caster.castAbility()
            const effects = add.mock.calls.map(([object]) => object).filter(object => object instanceof MagicShieldFx)
            expect(effects).toHaveLength(1)
            expect([effects[0].x, effects[0].y, effects[0].scale]).toEqual([caster.x, caster.y, caster.scale * .4])
            expect(caster.casting).toBe(false)
            expect(caster.shield).toBeGreaterThan(0)
            caster.loseShield(caster.shield / 2)
            expect(caster.manaLocked).toBe(true)
            caster.loseShield(caster.shield)
            expect(caster.manaLocked).toBe(false)
            caster.manaLocked = true
            caster.emit("shield-broken")
            expect(caster.manaLocked).toBe(true)
            caster.manaLocked = false
            add.mockClear()
        }
    })

    it.each(["attacking1", "attacking2"] as const)("%s damages the target and shows its loss only on impact", action => {
        const { caster, target, scene, lastPlay, anims } = setup()
        expect(scene.state).toBe("fighting")
        vi.spyOn(caster, "getAttackingAnimation").mockReturnValue(action)
        // Keep the actual children attached by DamageNumbers, before the float tween starts.
        const layer = (x: number, y: number, text: string) => Object.assign(new Phaser.GameObjects.Sprite(scene, x, y, ""), {
            text,
            setText(value: string) { this.text = value; return this },
            setOrigin() { return this },
            setShadow() { return this },
        })
        const container = vi.fn((x: number, y: number, list: ReturnType<typeof layer>[]) =>
            Object.assign(new Phaser.GameObjects.Sprite(scene, x, y, ""), { list }))
        Object.assign(scene, { add: permissive({ text: layer, container }) })
        const text = vi.spyOn(damageNumbers, "showDamageText")
        const before = target.health
        const impact = LPC_SPRITESHEET_IMPACT_FRAMES[action]
        Object.assign(caster, { anims: { get: () => undefined, stop: vi.fn() } })
        caster.startAttack()
        const key = lastPlay(caster)!
        let remaining = before
        for (let index = 1; index <= anims.get(key).frames.length; index++) {
            caster.emit("animationupdate", { key }, { index })
            if (index === impact) {
                remaining = target.health
                expect(remaining).toBeLessThan(before)
                expect(text).toHaveBeenCalledWith(scene, target.x, target.y, Math.round(before - remaining), expect.any(Object))
                expect(container).toHaveBeenCalledTimes(1)
                const number = container.mock.results[0].value
                expect(number.visible).toBe(true)
                expect(number.alpha).toBeGreaterThan(0)
                expect(Math.abs(number.x - target.x)).toBeLessThanOrEqual(2)
                expect(number.y).toBe(target.y - 18)
                expect(number.list).toHaveLength(2)
                for (const child of number.list) {
                    expect(child.visible).toBe(true)
                    expect(child.alpha).toBeGreaterThan(0)
                    expect(child.text).toBe(String(Math.round(before - remaining)))
                }
            }
            expect(target.health).toBe(remaining)
            expect(text).toHaveBeenCalledTimes(index < impact ? 0 : 1)
            expect(container).toHaveBeenCalledTimes(index < impact ? 0 : 1)
        }
        caster.emit("animationcomplete", { key })
        expect(target.health).toBe(remaining)
        expect(text).toHaveBeenCalledTimes(1)
        expect(container).toHaveBeenCalledTimes(1)
    })

    it("preserves the seeded weighted picks, subsequent loot rolls and single damage tick", () => {
        const { caster, lastPlay, anims } = setup()
        const actual = new RandomDataGenerator(["GRI-39"])
        const expected = new RandomDataGenerator(["GRI-39"])
        const pick = vi.spyOn(Phaser.Math.RND, "weightedPick").mockImplementation(actual.weightedPick.bind(actual))
        vi.spyOn(Phaser.Math.RND, "pick").mockImplementation(actual.pick.bind(actual))
        const land = vi.spyOn(caster, "landAttack").mockImplementation(() => {})
        Object.assign(caster, { anims: { get: () => undefined, stop: vi.fn() } })
        const play = vi.spyOn(caster, "play")
        const variants = new Set<string>()
        for (let i = 0; i < 12; i++) {
            const action = expected.weightedPick([1, 2]) === 1 ? "attacking1" : "attacking2"
            variants.add(action)
            caster.attackSpeed = i % 2 ? .75 : 1.5
            caster.startAttack()
            const key = lastPlay(caster)!
            expect(pick).toHaveBeenNthCalledWith(i + 1, [1, 2])
            expect(key).toContain(`-${action}-`)
            const loot = ["gold", "component", "artifact"]
            expect(RNG.pick(loot)).toBe(expected.pick(loot))
            expect(actual.state()).toBe(expected.state())
            const count = lpcSpritesheetAnimation(action).usedFramesPerRow
            expect(anims.get(key).frames).toHaveLength(count)
            expect(play).toHaveBeenLastCalledWith({ key, frameRate: count * caster.attackSpeed, repeat: 0 }, expect.any(Boolean))
            for (let index = 1; index <= count; index++) {
                caster.emit("animationupdate", { key }, { index })
                expect(land).toHaveBeenCalledTimes(index < LPC_SPRITESHEET_IMPACT_FRAMES[action] ? 0 : 1)
            }
            caster.emit("animationcomplete", { key })
            land.mockClear()
        }
        expect(variants.size).toBe(2)
    })

    it("shares animations with bosses and both summoners, tinting only Zairon's minion", () => {
        const { caster, target, addEnemy, scene, anims } = setup()
        expect(Skeleton.weightedList).toContain(name)
        const animations = () => [...anims.animations.values()].filter(anim => anim.key.startsWith(`${name}-`))
        const before = animations()
        expect(before).toHaveLength(mode === "atlas" ? 20 : 16)
        const boss = addEnemy(MonsterRegistry.create(name, scene))
        const mult = 4
        boss.makeBoss(boss.calculateCR() * mult)
        expect(boss.baseScale).toBeCloseTo(scaledMonsterBaseScale(caster.baseScale, mult))
        const necro = addEnemy(new SkeletonNecromancer(scene))
        necro.target = target
        vi.spyOn(RNG, "weightedPick").mockReturnValue(name)
        const summon = Summon.summon.bind(Summon)
        const tints = [vi.fn(), vi.fn()]
        let i = 0
        const calls = vi.spyOn(Summon, "summon").mockImplementation((...args) => Object.assign(summon(...args), { setTint: tints[i++] }))
        target.castAbility()
        necro.castAbility()
        expect(calls.mock.calls.map(([key]) => key)).toEqual([name, name])
        expect(tints[0]).toHaveBeenCalledWith(0x6645aa)
        expect(tints[1]).not.toHaveBeenCalled()
        expect(animations()).toEqual(before)
    })
})
