import { afterEach, describe, expect, it, vi } from "vitest"

const phaser = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    ;(globalThis as Record<string, unknown>).Phaser = runtime
    return runtime
})

vi.mock("phaser", () => new Proxy({ __esModule: true }, {
    get: (target, key) => key === "default" ? phaser : key in target ? Reflect.get(target, key) : phaser[key],
    has: () => true,
}))

import "../../src/game/scenes/Game"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { migratedCreatureVisual } from "../../src/game/creature/visual/migratedCreatureVisual"
import { getJsonAtlasImpactFrames, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { LPC_SPELLCASTER_ATTACK } from "../../src/game/creature/visual/LpcSpellcasterLayout"
import { Explosion } from "../../src/game/fx/Explosion"
import { Fireball } from "../../src/game/objects/Projectile/Fireball"
import { createCombatArena } from "../support/combatArena"
import { committedAtlasJson } from "../support/creatureWorld"
import type { FakeAnimationManager } from "../support/fakeAnimationManager"
import type * as Migration from "../../src/game/creature/visual/CreatureVisualMigration"

const registered = CreatureVisualRegistry.get("megumin")!

afterEach(() => {
    CreatureVisualRegistry.register("megumin", registered)
    vi.restoreAllMocks()
})

describe("Megumin's rig and legacy combat visuals", () => {
    it("keeps the original point and victim when lethal damage immediately changes the caster's target", () => {
        const arena = createCombatArena()
        const mage = arena.addPlayer(CharacterRegistry.create("megumin", arena.scene, "caster"))
        const primary = arena.addEnemy(MonsterRegistry.create("skeleton", arena.scene), 160, 90)
        const next = arena.addEnemy(MonsterRegistry.create("skeleton", arena.scene), 110, 50)
        mage.target = primary
        const { x, y } = primary
        const direct = vi.spyOn(primary, "takeDamage").mockImplementation(() => {
            primary.health = 0
            primary.setActive(false).setPosition(-1, -1)
            mage.target = next
            return 1
        })
        const secondary = vi.spyOn(next, "takeDamage")
        mage.castAbility()
        const overlaps = arena.overlaps.filter(({ projectile }) => projectile instanceof Explosion)
        expect(overlaps).toHaveLength(2)
        const explosion = overlaps[0].projectile as Explosion
        expect(explosion).toMatchObject({ x, y, target: primary })
        for (const contact of overlaps) {
            contact.callback(explosion, primary)
            contact.callback(explosion, next)
        }
        expect(direct).toHaveBeenCalledTimes(1)
        expect(secondary).toHaveBeenCalledTimes(1)
        explosion.destroy()
        expect(overlaps.every((entry) => entry.destroyed)).toBe(true)
    })

    it.each([
        { legacy: false, actions: ["attacking1", "attacking2", "attacking1"] },
        { legacy: true, actions: ["attacking", "attacking"] },
    ])("plays $actions, one Fireball at each impact, without drawing gameplay random numbers", ({ legacy, actions }) => {
        CreatureVisualRegistry.register("megumin", migratedCreatureVisual("megumin", new Set(legacy ? ["megumin"] : [])))
        const arena = createCombatArena()
        const { scene } = arena
        Object.assign(scene, { cache: { json: { get: committedAtlasJson } } })
        const warn = vi.spyOn(console, "warn")
        const mage = arena.addPlayer(CharacterRegistry.create("megumin", scene, "mage"))
        const anims = scene.anims as unknown as FakeAnimationManager
        const count = anims.createCalls
        arena.addPlayer(CharacterRegistry.create("megumin", scene, "second-mage"))
        expect(anims.createCalls).toBe(count)

        const target = arena.addEnemy(MonsterRegistry.create("skeleton", scene), 64, 0)
        mage.target = target
        // Phaser.Math.RND also rolls the victory loot: the visual choice must not advance it.
        const random = [vi.spyOn(Phaser.Math.RND, "pick"), vi.spyOn(Phaser.Math.RND, "weightedPick")]
        const impacts = legacy ? undefined : getJsonAtlasImpactFrames(committedAtlasJson("megumin-atlas-data") as JsonAtlasData)
        const fireballs = () => new Set(arena.overlaps.map(({ projectile }) => projectile).filter((projectile) => projectile instanceof Fireball))

        actions.forEach((action, attack) => {
            const impact = impacts ? impacts.get(action)! : LPC_SPELLCASTER_ATTACK.impactFrame
            expect(impact).toBeGreaterThan(1)
            mage.attacking = false
            mage.startAttack()
            const key = arena.lastPlay(mage)!
            expect(key).toBe(`megumin-${action}-${mage.facing}`)
            const frames = anims.get(key).frames
            for (let index = 1; index <= frames.length; index++) {
                mage.emit("animationupdate", { key }, { index })
                expect(fireballs().size).toBe(attack + (index < impact ? 0 : 1))
            }
            mage.emit("animationcomplete", { key })
        })
        for (const spy of random) expect(spy).not.toHaveBeenCalled()
        expect(warn.mock.calls.flat().join(" ")).not.toContain("Missing creature animation")

        const damage = vi.spyOn(target, "takeDamage")
        mage.castAbility()
        expect(damage).toHaveBeenCalledWith(expect.any(Number), mage, "fire", expect.any(Boolean), true, mage.abilityName)
        const explosion = arena.overlaps.find(({ projectile }) => projectile instanceof Explosion)?.projectile
        expect(explosion).toMatchObject({ x: target.x, y: target.y, target })
    })

    it("falls back to the default LPC sheet once removed from RIG_ATLAS_MIGRATIONS, and every character still registers", async () => {
        const names = CharacterRegistry.getAllRegistered()
        vi.resetModules()
        vi.doMock("../../src/game/creature/visual/CreatureVisualMigration", async (original) => {
            const module = (await original()) as typeof Migration
            const migrations = module.RIG_ATLAS_MIGRATIONS.filter(({ name }) => name !== "megumin")
            return { ...module, RIG_ATLAS_MIGRATIONS: migrations, rigAtlasMigration: (name: string) => migrations.find((entry) => entry.name === name) }
        })
        try {
            const { CharacterRegistry: delisted } = await import("../../src/game/creature/CharacterRegistry")
            const { CreatureVisualRegistry: visuals } = await import("../../src/game/creature/visual/CreatureVisualRegistry")
            const sheets = await import("../../src/game/creature/visual/SpritesheetCreatureVisualDefinition")
            const atlases = await import("../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition")
            expect(delisted.getAllRegistered()).toEqual(names)
            const megumin = visuals.get("megumin")
            expect(megumin).toBeInstanceOf(sheets.SpritesheetCreatureVisualDefinition)
            expect(megumin).not.toBeInstanceOf(sheets.SvgSpritesheetCreatureVisualDefinition)
            expect(visuals.get("dranho")).toBeInstanceOf(atlases.JsonAtlasCreatureVisualDefinition)
        } finally {
            vi.doUnmock("../../src/game/creature/visual/CreatureVisualMigration")
            vi.resetModules()
        }
    })

    it.each([undefined, { animations: { attacking1_down: ["missing-frame"] }, frames: {} }])(
        "fails explicitly when the atlas cache is missing or malformed (%j)",
        (data) => {
            const { scene } = createCombatArena()
            Object.assign(scene, { cache: { json: { get: () => data } } })
            expect(() => CharacterRegistry.create("megumin", scene, "invalid-atlas")).toThrow(/Atlas animation/)
        },
    )
})
