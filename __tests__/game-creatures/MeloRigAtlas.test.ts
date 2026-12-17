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
import { characterPortraitPath, legacyPortraitPath, rigAtlasMigration, rigAtlasPaths, rigPortraitPath } from "../../src/game/creature/visual/CreatureVisualMigration"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { SpritesheetCreatureVisualDefinition, SvgSpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { getJsonAtlasImpactFrames, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { LPC_SPELLCASTER_ATTACK, LPC_SPELLCASTER_ATTACK_ROWS, LPC_SPELLCASTER_CASTING } from "../../src/game/creature/visual/LpcSpellcasterLayout"
import { LpcSpellcasterCharacter } from "../../src/game/creature/character/LpcSpellcasterCharacter"
import type { Creature } from "../../src/game/creature/Creature"
import { HolyHeal } from "../../src/game/fx/HolyHeal"
import { Holybolt } from "../../src/game/objects/Projectile/Holybolt"
import { MELO_KIT_PARTS, MELO_SKIN } from "../../assets-src/creatures/melo/melo.skin"
import { createCombatArena } from "../support/combatArena"
import { committedAtlasJson } from "../support/creatureWorld"
import type { FakeAnimationManager } from "../support/fakeAnimationManager"
import type * as Migration from "../../src/game/creature/visual/CreatureVisualMigration"

const registered = CreatureVisualRegistry.get("melo")!

afterEach(() => {
    CreatureVisualRegistry.register("melo", registered)
    vi.restoreAllMocks()
})

function useVisual(legacy: boolean) {
    CreatureVisualRegistry.register("melo", migratedCreatureVisual("melo", new Set(legacy ? ["melo"] : [])))
}

describe("Melo's rig atlas and legacy LPC sheet (GRI-67)", () => {
    it("is registered on his own -rig atlas next to the untouched LPC sheet, with the LPC spellcaster rows on the legacy side", () => {
        const migration = rigAtlasMigration("melo")!
        expect(migration).toEqual({ name: "melo", kind: "character", legacy: "lpc" })
        const paths = rigAtlasPaths(migration)
        expect(paths.atlasPath).toBe("spritesheets/characters/melo-rig.json")
        expect(paths.legacyPath).toBe("spritesheets/characters/melo.png")
        expect(registered).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)

        const atlas = committedAtlasJson("melo-atlas-data") as JsonAtlasData & { meta: { creature: string; legacy: { path: string; layout: string; attacks: unknown; casting: unknown } } }
        expect(atlas.meta.creature).toBe("melo")
        expect(atlas.meta.legacy).toEqual({ path: paths.legacyPath, layout: "lpc", attacks: LPC_SPELLCASTER_ATTACK_ROWS, casting: LPC_SPELLCASTER_CASTING })
    })

    it.each([
        { legacy: false, actions: ["attacking1", "attacking2", "attacking1"] },
        { legacy: true, actions: ["attacking", "attacking"] },
    ])("plays $actions, one Holybolt at each impact, without drawing gameplay random numbers", ({ legacy, actions }) => {
        useVisual(legacy)
        const arena = createCombatArena()
        const { scene } = arena
        Object.assign(scene, { cache: { json: { get: committedAtlasJson } } })
        const warn = vi.spyOn(console, "warn")
        const melo = arena.addPlayer(CharacterRegistry.create("melo", scene, "melo"))
        expect(melo).toBeInstanceOf(LpcSpellcasterCharacter)
        const anims = scene.anims as unknown as FakeAnimationManager
        const count = anims.createCalls
        arena.addPlayer(CharacterRegistry.create("melo", scene, "second-melo"))
        expect(anims.createCalls).toBe(count)

        const target = arena.addEnemy(MonsterRegistry.create("skeleton", scene), 64, 0)
        melo.target = target
        // Phaser.Math.RND also rolls the victory loot: the visual choice must not advance it.
        const random = [vi.spyOn(Phaser.Math.RND, "pick"), vi.spyOn(Phaser.Math.RND, "weightedPick")]
        const impacts = legacy ? undefined : getJsonAtlasImpactFrames(committedAtlasJson("melo-atlas-data") as JsonAtlasData)
        const bolts = () => new Set(arena.overlaps.map(({ projectile }) => projectile).filter((projectile) => projectile instanceof Holybolt))

        actions.forEach((action, attack) => {
            const impact = impacts ? impacts.get(action)! : LPC_SPELLCASTER_ATTACK.impactFrame
            expect(impact).toBeGreaterThan(1)
            melo.attacking = false
            melo.startAttack()
            const key = arena.lastPlay(melo)!
            expect(key).toBe(`melo-${action}-${melo.facing}`)
            const frames = anims.get(key).frames
            if (legacy) expect(frames).toHaveLength(LPC_SPELLCASTER_ATTACK.usedFramesPerRow)
            for (let index = 1; index <= frames.length; index++) {
                melo.emit("animationupdate", { key }, { index })
                expect(bolts().size).toBe(attack + (index < impact ? 0 : 1))
            }
            melo.emit("animationcomplete", { key })
        })
        for (const spy of random) expect(spy).not.toHaveBeenCalled()
        expect(warn.mock.calls.flat().join(" ")).not.toContain("Missing creature animation")
    })

    it.each([false, true])("Healing Prayer heals the three allies with the lowest health share, with a HolyHeal on each (legacy: %s)", (legacy) => {
        useVisual(legacy)
        const arena = createCombatArena()
        const { scene } = arena
        Object.assign(scene, { cache: { json: { get: committedAtlasJson } } })
        const melo = arena.addPlayer(CharacterRegistry.create("melo", scene, "melo"))
        const allies = ["dranho", "iago", "chichi", "arthas"].map((name, index) => arena.addPlayer(CharacterRegistry.create(name, scene, name), 40 * (index + 1), 20 * index))
        melo.target = arena.addEnemy(MonsterRegistry.create("skeleton", scene), 64, 0)

        const shares = new Map<Creature, number>([[melo, 1], [allies[0], 0.9], [allies[1], 0.2], [allies[2], 0.6], [allies[3], 0.4]])
        for (const [unit, share] of shares) unit.health = unit.maxHealth * share
        const expected = [allies[1], allies[3], allies[2]]

        const heals = new Map<Creature, ReturnType<typeof vi.spyOn>>()
        for (const unit of shares.keys()) heals.set(unit, vi.spyOn(unit, "heal"))
        const fx: { x: number; y: number }[] = []
        vi.spyOn(HolyHeal.prototype, "initAnimation").mockImplementation(function (this: HolyHeal) {
            fx.push({ x: this.x, y: this.y })
        })

        const before = new Map([...shares.keys()].map((unit) => [unit, unit.health]))

        melo.castAbility()

        for (const [unit, spy] of heals) {
            if (expected.includes(unit)) {
                expect(spy).toHaveBeenCalledWith(expect.any(Number), { healer: melo, source: melo.abilityName })
                expect(unit.health, unit.name).toBeGreaterThan(before.get(unit)!)
                expect(unit.health, unit.name).toBeLessThanOrEqual(unit.maxHealth)
            } else {
                expect(spy).not.toHaveBeenCalled()
                expect(unit.health, unit.name).toBe(before.get(unit))
            }
        }
        expect(fx).toEqual(expected.map(({ x, y }) => ({ x, y })))
        expect(melo.casting).toBe(false)
    })

    it("shows the portrait of the visual he plays: the rig portrait with the atlas, the old one with the legacy sheet", () => {
        const atlas = new Set<string>()
        const legacy = new Set(["melo"])
        expect(migratedCreatureVisual("melo", atlas)).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        expect(characterPortraitPath("melo", atlas)).toBe(rigPortraitPath("melo"))
        const sheet = migratedCreatureVisual("melo", legacy)
        expect(sheet).toBeInstanceOf(SpritesheetCreatureVisualDefinition)
        expect(sheet).not.toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        expect(characterPortraitPath("melo", legacy)).toBe(legacyPortraitPath("melo"))
    })

    it("falls back to the default LPC sheet once removed from RIG_ATLAS_MIGRATIONS, and every character still registers", async () => {
        const names = CharacterRegistry.getAllRegistered()
        vi.resetModules()
        vi.doMock("../../src/game/creature/visual/CreatureVisualMigration", async (original) => {
            const module = (await original()) as typeof Migration
            const migrations = module.RIG_ATLAS_MIGRATIONS.filter(({ name }) => name !== "melo")
            return { ...module, RIG_ATLAS_MIGRATIONS: migrations, rigAtlasMigration: (name: string) => migrations.find((entry) => entry.name === name) }
        })
        try {
            const { CharacterRegistry: delisted } = await import("../../src/game/creature/CharacterRegistry")
            const { CreatureVisualRegistry: visuals } = await import("../../src/game/creature/visual/CreatureVisualRegistry")
            const sheets = await import("../../src/game/creature/visual/SpritesheetCreatureVisualDefinition")
            const atlases = await import("../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition")
            expect(delisted.getAllRegistered()).toEqual(names)
            const melo = visuals.get("melo")
            expect(melo).toBeInstanceOf(sheets.SpritesheetCreatureVisualDefinition)
            expect(melo).not.toBeInstanceOf(sheets.SvgSpritesheetCreatureVisualDefinition)
            expect(visuals.get("megumin")).toBeInstanceOf(atlases.JsonAtlasCreatureVisualDefinition)
            expect(visuals.get("dranho")).toBeInstanceOf(atlases.JsonAtlasCreatureVisualDefinition)
        } finally {
            vi.doUnmock("../../src/game/creature/visual/CreatureVisualMigration")
            vi.resetModules()
        }
    })

    it.each([undefined, { animations: { attacking1_down: ["missing-frame"] }, frames: {} }])(
        "fails explicitly when the atlas cache is missing or malformed (%j)",
        (data) => {
            useVisual(false)
            const { scene } = createCombatArena()
            Object.assign(scene, { cache: { json: { get: () => data } } })
            expect(() => CharacterRegistry.create("melo", scene, "invalid-atlas")).toThrow(/Atlas animation/)
        },
    )
})

describe("Melo's equipment kit", () => {
    it("draws every kit slot in every view and never binds one to an effect, so no clip can drop or swap it", () => {
        const prefixes = { front: "f", back: "b", side: "s" } as const
        for (const [view, prefix] of Object.entries(prefixes) as [keyof typeof prefixes, string][]) {
            for (const slot of MELO_KIT_PARTS) {
                const id = `${prefix}-${slot}`
                const part = MELO_SKIN.parts.find((candidate) => candidate.id === id)
                expect(part, id).toMatchObject({ view, layer: "body" })
                expect(part?.effect, id).toBeUndefined()
                expect(MELO_SKIN.drawOrder[view], id).toContain(id)
            }
            // No weapon: the body is the kit plus both arms.
            const body = MELO_SKIN.parts.filter((part) => part.view === view && part.layer === "body").map((part) => part.id.slice(prefix.length + 1))
            expect(body.filter((slot) => !/^(upperarm|forearm|hand)-[lr]$/.test(slot)).sort()).toEqual([...MELO_KIT_PARTS].sort())
        }
    })
})
