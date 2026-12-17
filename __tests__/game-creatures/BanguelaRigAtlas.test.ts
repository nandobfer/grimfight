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
import { Character } from "../../src/game/creature/character/Character"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { characterPortraitPath, legacyPortraitPath, rigPortraitPath } from "../../src/game/creature/visual/CreatureVisualMigration"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { migratedCreatureVisual } from "../../src/game/creature/visual/migratedCreatureVisual"
import { getJsonAtlasImpactFrames, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { LPC_SPELLCASTER_ANIMATIONS, LPC_SPELLCASTER_ATTACK } from "../../src/game/creature/visual/LpcSpellcasterLayout"
import { Fireball } from "../../src/game/objects/Projectile/Fireball"
import { createCombatArena } from "../support/combatArena"
import { committedAtlasJson } from "../support/creatureWorld"
import type { FakeAnimationManager } from "../support/fakeAnimationManager"
import type * as Migration from "../../src/game/creature/visual/CreatureVisualMigration"

// GRI-59: Banguela in combat with his rig atlas and with his legacy LPC sheet (the spellcaster rows).

const registered = CreatureVisualRegistry.get("banguela")!

afterEach(() => {
    CreatureVisualRegistry.register("banguela", registered)
    vi.restoreAllMocks()
})

describe("Banguela's rig and legacy combat visuals", () => {
    it.each([
        { legacy: false, actions: ["attacking1", "attacking2", "attacking1"] },
        { legacy: true, actions: ["attacking", "attacking"] },
    ])("plays $actions, one Fireball at each impact, without drawing gameplay random numbers", ({ legacy, actions }) => {
        CreatureVisualRegistry.register("banguela", migratedCreatureVisual("banguela", new Set(legacy ? ["banguela"] : [])))
        const arena = createCombatArena()
        const { scene } = arena
        Object.assign(scene, { cache: { json: { get: committedAtlasJson } } })
        const warn = vi.spyOn(console, "warn")
        // The legacy rows are applied only by the method Megumin shares (never by a copy in the class).
        const shared = vi.spyOn(Character.prototype as unknown as { extractLpcSpellcasterAnimations(): void }, "extractLpcSpellcasterAnimations")
        const banguela = arena.addPlayer(CharacterRegistry.create("banguela", scene, "banguela"))
        expect(shared).toHaveBeenCalledTimes(legacy ? 1 : 0)
        if (legacy) expect(shared.mock.contexts[0]).toBe(banguela)
        const anims = scene.anims as unknown as FakeAnimationManager
        const count = anims.createCalls
        arena.addPlayer(CharacterRegistry.create("banguela", scene, "second-banguela"))
        expect(anims.createCalls).toBe(count)

        if (legacy) {
            // The legacy sheet extracts the shared spellcaster rows (casting = the shoot row).
            expect(anims.get(`banguela-casting-${banguela.facing}`).frames).toHaveLength(LPC_SPELLCASTER_ANIMATIONS.casting.usedFramesPerRow)
            expect(anims.exists(`banguela-attacking1-${banguela.facing}`)).toBe(false)
        } else {
            expect(anims.exists(`banguela-attacking-${banguela.facing}`)).toBe(false)
        }

        const target = arena.addEnemy(MonsterRegistry.create("skeleton", scene), 64, 0)
        banguela.target = target
        // Phaser.Math.RND also rolls the victory loot: the visual choice must not advance it.
        const random = [vi.spyOn(Phaser.Math.RND, "pick"), vi.spyOn(Phaser.Math.RND, "weightedPick")]
        const impacts = legacy ? undefined : getJsonAtlasImpactFrames(committedAtlasJson("banguela-atlas-data") as JsonAtlasData)
        const fireballs = () => new Set(arena.overlaps.map(({ projectile }) => projectile).filter((projectile) => projectile instanceof Fireball))

        actions.forEach((action, attack) => {
            const impact = impacts ? impacts.get(action)! : LPC_SPELLCASTER_ATTACK.impactFrame
            expect(impact).toBeGreaterThan(1)
            banguela.attacking = false
            banguela.startAttack()
            const key = arena.lastPlay(banguela)!
            expect(key).toBe(`banguela-${action}-${banguela.facing}`)
            const frames = anims.get(key).frames
            for (let index = 1; index <= frames.length; index++) {
                banguela.emit("animationupdate", { key }, { index })
                expect(fireballs().size).toBe(attack + (index < impact ? 0 : 1))
            }
            banguela.emit("animationcomplete", { key })
        })
        for (const spy of random) expect(spy).not.toHaveBeenCalled()
        expect(warn.mock.calls.flat().join(" ")).not.toContain("Missing creature animation")
        // Each Fireball leaves Banguela's position.
        for (const fireball of fireballs()) expect(fireball.owner).toBe(banguela)
    })

    it("falls back to the default LPC sheet and the legacy portrait once removed from RIG_ATLAS_MIGRATIONS", async () => {
        const names = CharacterRegistry.getAllRegistered()
        expect(characterPortraitPath("banguela", new Set())).toBe(rigPortraitPath("banguela"))
        vi.resetModules()
        vi.doMock("../../src/game/creature/visual/CreatureVisualMigration", async (original) => {
            const module = (await original()) as typeof Migration
            const list = module.RIG_ATLAS_MIGRATIONS as unknown as { name: string }[]
            const index = list.findIndex(({ name }) => name === "banguela")
            if (index >= 0) list.splice(index, 1)
            return module
        })
        try {
            const { CharacterRegistry: delisted } = await import("../../src/game/creature/CharacterRegistry")
            const { CreatureVisualRegistry: visuals } = await import("../../src/game/creature/visual/CreatureVisualRegistry")
            const migration = await import("../../src/game/creature/visual/CreatureVisualMigration")
            const sheets = await import("../../src/game/creature/visual/SpritesheetCreatureVisualDefinition")
            const atlases = await import("../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition")
            expect(delisted.getAllRegistered()).toEqual(names)
            const banguela = visuals.get("banguela")
            expect(banguela).toBeInstanceOf(sheets.SpritesheetCreatureVisualDefinition)
            expect(banguela).not.toBeInstanceOf(atlases.JsonAtlasCreatureVisualDefinition)
            expect(visuals.get("megumin")).toBeInstanceOf(atlases.JsonAtlasCreatureVisualDefinition)
            // The production portrait selector, with no stored choice.
            expect(migration.characterPortraitPath("banguela", new Set())).toBe(legacyPortraitPath("banguela"))
        } finally {
            vi.doUnmock("../../src/game/creature/visual/CreatureVisualMigration")
            vi.resetModules()
        }
    })
})
