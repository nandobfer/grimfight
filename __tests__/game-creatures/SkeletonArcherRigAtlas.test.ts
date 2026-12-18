import "../support/skeletonRuntime"
import { EventEmitter } from "node:events"
import { afterEach, describe, expect, it, vi } from "vitest"
import "../../src/game/scenes/Game"
import { Necromancer } from "../../src/game/creature/classes/Necromancer"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { SkeletonArcher } from "../../src/game/creature/monsters/SkeletonArcher"
import { SkeletonNecromancer } from "../../src/game/creature/monsters/SkeletonNecromancer"
import * as migrations from "../../src/game/creature/visual/CreatureVisualMigration"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { LPC_SPRITESHEET_SHOOT_ANIMATION as shot } from "../../src/game/creature/visual/LpcSpritesheetLayout"
import { rigAtlasVisualOrDefault } from "../../src/game/creature/visual/migratedCreatureVisual"
import { SpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { Arrow } from "../../src/game/objects/Projectile/Arrow"
import { Summon } from "../../src/game/systems/Summon"
import { EventBus } from "../../src/game/tools/EventBus"
import { RNG } from "../../src/game/tools/RNG"
import { createCombatArena } from "../support/combatArena"
import { createCreatureScene } from "../support/creatureWorld"
import type { FakeAnimationManager } from "../support/fakeAnimationManager"

const name = "skeleton_archer"
const registered = CreatureVisualRegistry.get(name)!
const active = migrations.rigAtlasMigration(name)
afterEach(() => {
    EventBus.emit("gamestate", "idle")
    vi.restoreAllMocks()
    CreatureVisualRegistry.register(name, registered)
})

it("boots with only the LPC sheet when the migration is removed", () => {
    const fixture = migrations.RIG_ATLAS_MIGRATIONS.filter(entry => entry.name !== name)
    vi.spyOn(migrations, "rigAtlasMigration").mockImplementation(key => fixture.find(entry => entry.name === key))
    MonsterRegistry.register(name, SkeletonArcher, true, rigAtlasVisualOrDefault(name))
    const spritesheet = vi.fn()
    CreatureVisualRegistry.preload([name], { load: { spritesheet } } as unknown as Phaser.Scene)
    expect(spritesheet).toHaveBeenCalledWith(name, expect.stringContaining("monsters/skeleton_archer.png"), expect.anything())
    expect(rigAtlasVisualOrDefault("zombie")).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
    const { scene, anims } = createCreatureScene()
    MonsterRegistry.create(name, scene)
    expect(anims.exists(`${name}-casting-down`)).toBe(false)
    expect(anims.get(`${name}-attacking1-up`).frames[0].textureFrame).toBe(shot.startingFrame)
})

it.skipIf(!active).each([undefined, { animations: undefined }])("rejects absent or malformed animation metadata", data => {
    expect(registered).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
    const { scene } = createCreatureScene()
    vi.spyOn(scene.cache.json, "get").mockReturnValue(data)
    expect(() => MonsterRegistry.create(name, scene)).toThrow(/animation metadata not found/)
})

describe.each(active ? ["atlas", "legacy"] : ["legacy"])("Skeleton Archer: %s", mode => {
    function setup() {
        if (mode === "legacy") {
            const legacy = rigAtlasVisualOrDefault(name, new Set([name])) ?? SpritesheetCreatureVisualDefinition.monster(name)
            expect(legacy).toBeInstanceOf(SpritesheetCreatureVisualDefinition)
            CreatureVisualRegistry.register(name, legacy)
        }
        const arena = createCombatArena()
        const archer = arena.addEnemy(MonsterRegistry.create(name, arena.scene), 200, 140)
        const target = arena.addPlayer(new Necromancer(arena.scene, "zairon-test"), 300, 160)
        archer.target = target
        return { ...arena, archer, target, anims: arena.scene.anims as unknown as FakeAnimationManager }
    }

    it("alternates per unit without shifting seeded loot rolls or registering boss animations", () => {
        const { archer, anims, scene } = setup()
        const created = anims.createCalls
        const boss = MonsterRegistry.create(name, scene)
        boss.makeBoss(archer.challengeRating * 4)
        expect(boss.baseScale).toBeGreaterThan(archer.baseScale)
        expect(anims.createCalls).toBe(created)
        let seed = 40
        const pick = vi.spyOn(Phaser.Math.RND, "weightedPick").mockImplementation(<T>(items: T[]) => {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
            return items[seed % items.length]
        })
        const loot = () => Phaser.Math.RND.weightedPick(["gold", "bow", "sword", "belt", "rod"])
        const units = [archer, archer, boss, archer, boss]
        const baseline = units.map(loot)
        seed = 40
        pick.mockClear()
        const results = units.map(unit => [unit.getAttackingAnimation(), loot()])
        expect(results.map(([key]) => key)).toEqual(["attacking1", "attacking2", "attacking1", "attacking1", "attacking2"])
        expect(results.map(([, item]) => item)).toEqual(baseline)
        expect(pick).toHaveBeenCalledTimes(units.length)
    })

    it("fires once at the same LPC tick for each attack and speed", () => {
        const { archer, target, lastPlay, anims } = setup()
        Object.assign(archer, { anims: { get: () => undefined, stop: vi.fn() } })
        const play = vi.spyOn(archer, "play")
        const fire = vi.spyOn(Arrow.prototype, "fire").mockReturnThis()
        for (const speed of [0.75, 1.5]) {
            archer.attackSpeed = speed
            archer.startAttack()
            const key = lastPlay(archer)!
            expect(play).toHaveBeenLastCalledWith({ key, frameRate: shot.usedFramesPerRow * speed, repeat: 0 }, expect.any(Boolean))
            expect(anims.get(key).frames).toHaveLength(shot.usedFramesPerRow)
            for (let index = 1; index <= shot.usedFramesPerRow; index++) {
                archer.emit("animationupdate", { key }, { index })
                expect(fire).toHaveBeenCalledTimes(index < shot.impactFrame ? 0 : 1)
            }
            archer.emit("animationcomplete", { key })
            expect(fire).toHaveBeenCalledWith(target)
            expect(fire.mock.contexts[0]).toMatchObject({ x: archer.x, y: archer.y })
            fire.mockClear()
        }
    })

    it("shows the physical arrow from launch without a displaced copy in every direction", () => {
        const { archer, target, scene, resolveProjectiles } = setup()
        const fire = vi.spyOn(Arrow.prototype, "fire")
        const image = vi.fn(scene.add.image.bind(scene.add))
        const events = new EventEmitter()
        Object.assign(scene, { add: Object.assign(scene.add, { image }), events })
        archer.setScale(1.6)
        for (const [direction, dx, dy] of [["left", -1, 0], ["right", 1, 0], ["up", 0, -1], ["down", 0, 1]] as const) {
            target.setPosition(archer.x + dx * 150, archer.y + dy * 150)
            for (const action of ["attacking1", "attacking2"]) {
                const frame = `${action}_${direction}_4`
                Object.assign(archer, { frame: { name: mode === "atlas" ? frame : shot.startingFrame } })
                for (const piercing of [false, true]) {
                    target.health = 10000
                    image.mockClear()
                    if (piercing) archer.castAbility()
                    else archer.landAttack()
                    const arrow = fire.mock.contexts.at(-1) as Arrow
                    expect([arrow.startX, arrow.startY]).toEqual([archer.x, archer.y])
                    expect(fire).toHaveBeenLastCalledWith(target)
                    expect(image).not.toHaveBeenCalled()
                    expect(arrow.visible).toBe(true)
                    expect([arrow.x, arrow.y]).toEqual([arrow.startX, arrow.startY])
                    events.emit("render")
                    expect(arrow.visible).toBe(true)
                    expect(events.listenerCount("render")).toBe(0)
                    resolveProjectiles()
                    expect(target.health).toBeLessThan(10000)
                }
            }
        }
    })

    it("cannot resurrect an arrow intercepted before the first render", () => {
        const { archer, scene } = setup()
        const events = new EventEmitter()
        Object.assign(scene, { events })
        Object.assign(archer, { frame: { name: mode === "atlas" ? "attacking1_right_4" : shot.startingFrame } })
        const fire = vi.spyOn(Arrow.prototype, "fire")
        archer.landAttack()
        const arrow = fire.mock.contexts[0] as Arrow
        expect(arrow.visible).toBe(true)
        arrow.destroy(true)
        expect(events.listenerCount("render")).toBe(0)
        events.emit("render")
        expect(arrow.active).toBe(false)
    })

    it("launches Piercing Shot immediately and applies its critical result once on contact", () => {
        const { archer, target, resolveProjectiles } = setup()
        const fire = vi.spyOn(Arrow.prototype, "fire")
        const hit = vi.spyOn(target, "takeDamage")
        const damage = vi.spyOn(archer, "calculateDamage").mockReturnValue({ value: 11, crit: true })
        const before = target.health
        archer.castAbility()
        expect(archer.casting).toBe(false)
        expect(fire).toHaveBeenCalledExactlyOnceWith(target)
        const arrow = fire.mock.contexts[0] as Arrow
        expect([arrow.startX, arrow.startY]).toEqual([archer.x, archer.y])
        expect(hit).not.toHaveBeenCalled()
        expect(target.health).toBe(before)
        resolveProjectiles()
        expect(target.health).toBeLessThan(before)
        const after = target.health
        resolveProjectiles()
        expect(target.health).toBe(after)
        expect(damage).toHaveBeenCalledOnce()
        expect(hit).toHaveBeenCalledExactlyOnceWith(11, archer, "normal", true, true, "Piercing Shot")
        expect(arrow.active).toBe(false)
    })

    it("reuses the archer's animations for both summoners and preserves Zairon's tint", () => {
        const { scene, target, addEnemy, anims } = setup()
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
        expect(before).toHaveLength(mode === "atlas" ? 20 : 16)
        expect(animations()).toEqual(before)
    })
})
