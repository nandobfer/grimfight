import { describe, expect, it, vi } from "vitest"

// GRI-69: reverting Fandral for good is removing his `RIG_ATLAS_MIGRATIONS` entry and nothing else.
// The character registry is loaded here exactly as the game loads it, with that entry removed: it
// must still load, register Fandral on fandral.svg and keep the other migrated characters.
const phaser = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    ;(globalThis as Record<string, unknown>).Phaser = runtime
    return { runtime }
})

vi.mock("phaser", () => {
    const runtime = phaser.runtime
    return new Proxy(
        { __esModule: true },
        {
            get: (target, key) => (key === "default" ? runtime : key in target ? Reflect.get(target, key) : runtime[key]),
            has: () => true,
        }
    )
})

/** The migration list without the Fandral entry; every lookup goes through the trimmed list. */
vi.mock("../../src/game/creature/visual/CreatureVisualMigration", async (importOriginal) => {
    const actual = await importOriginal<typeof import("../../src/game/creature/visual/CreatureVisualMigration")>()
    const list = actual.RIG_ATLAS_MIGRATIONS.filter((migration) => migration.name !== "fandral")
    const rigAtlasMigration = (name: string) => list.find((migration) => migration.name === name)
    return {
        ...actual,
        RIG_ATLAS_MIGRATIONS: list,
        rigAtlasMigration,
        loadLegacyCreatureVisuals: () => new Set<string>(),
        creatureVisualChoice: (name: string, legacy: ReadonlySet<string> = new Set()) => {
            if (!rigAtlasMigration(name)) throw new Error(`"${name}" is not a creature migrated to a rig atlas`)
            return legacy.has(name) ? "legacy" : "atlas"
        },
    }
})

import { Game } from "../../src/game/scenes/Game"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { RIG_ATLAS_MIGRATIONS, rigAtlasTextures } from "../../src/game/creature/visual/CreatureVisualMigration"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { SvgSpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { SVG_SPRITESHEET_ANIMATIONS } from "../../src/game/creature/visual/SvgSpritesheetLayout"
import { createCreatureScene } from "../support/creatureWorld"
import { CREATURE_RIGS } from "../../scripts/creature-rig/creatures"
import { rigCatalogProblems } from "../support/rigCatalog"
import { textureVisuals } from "../support/textureVisuals"

void Game

describe("removing Fandral from the migration list (GRI-69)", () => {
    it("the registry still loads, with Fandral on fandral.svg", () => {
        expect(RIG_ATLAS_MIGRATIONS.map((migration) => migration.name)).not.toContain("fandral")
        const visual = CreatureVisualRegistry.get("fandral")
        expect(visual).toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        expect(visual).not.toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        expect(visual?.textureKey).toBe("fandral")

        const { scene, anims } = createCreatureScene()
        CharacterRegistry.create("fandral", scene, "fandral-reverted")
        for (const animation of SVG_SPRITESHEET_ANIMATIONS) expect(anims.exists(creatureAnimationKey("fandral", animation.key, "down"))).toBe(true)
    })

    it("his atlas stays exported for the preview, and the exported catalog stays consistent with the trimmed list", () => {
        expect(CREATURE_RIGS.map((entry) => entry.name)).toContain("fandral")
        expect(rigCatalogProblems(CREATURE_RIGS, RIG_ATLAS_MIGRATIONS)).toEqual([])
    })

    it("every character stays registered, and the other migrated characters keep their atlas", () => {
        expect(CharacterRegistry.getAllRegistered()).toContain("fandral")
        const characters = RIG_ATLAS_MIGRATIONS.filter((entry) => entry.kind === "character")
        expect(characters.length).toBeGreaterThan(0)
        for (const migration of characters) {
            // Every texture of the migration keeps its atlas: the character's own and each form's (Helyna's
            // shapeshift visual holds her atlas and her bear and jaguar atlases).
            const visuals = textureVisuals(CreatureVisualRegistry.get(migration.name))
            expect(visuals.map((visual) => (visual as JsonAtlasCreatureVisualDefinition).textureKey), migration.name).toEqual(rigAtlasTextures(migration).map((texture) => texture.name))
            for (const visual of visuals) expect(visual, migration.name).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        }
    })
})
