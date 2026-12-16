import { describe, expect, it, vi } from "vitest"

// GRI-63: reverting Rukia for good is removing her `RIG_ATLAS_MIGRATIONS` entry and nothing else.
// The character registry is loaded here exactly as the game loads it, with that entry removed: it
// must still load, register Rukia on her default LPC sheet and keep every other migration.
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

/** The migration list without Rukia; every lookup goes through the trimmed list. */
vi.mock("../../src/game/creature/visual/CreatureVisualMigration", async (importOriginal) => {
    const actual = await importOriginal<typeof import("../../src/game/creature/visual/CreatureVisualMigration")>()
    const list = actual.RIG_ATLAS_MIGRATIONS.filter((migration) => migration.name !== "rukia")
    const rigAtlasMigration = (name: string) => list.find((migration) => migration.name === name)
    const creatureVisualChoice = (name: string, legacy: ReadonlySet<string> = new Set()) => {
        if (!rigAtlasMigration(name)) throw new Error(`"${name}" is not a creature migrated to a rig atlas`)
        return legacy.has(name) ? "legacy" : "atlas"
    }
    return {
        ...actual,
        RIG_ATLAS_MIGRATIONS: list,
        rigAtlasMigration,
        loadLegacyCreatureVisuals: () => new Set<string>(),
        pageLegacyCreatureVisuals: () => new Set<string>(),
        creatureVisualChoice,
        characterPortraitPath: (name: string) =>
            rigAtlasMigration(name)?.kind === "character" && creatureVisualChoice(name) === "atlas" ? actual.rigPortraitPath(name) : actual.legacyPortraitPath(name),
    }
})

import { Game } from "../../src/game/scenes/Game"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { characterPortraitPath, RIG_ATLAS_MIGRATIONS } from "../../src/game/creature/visual/CreatureVisualMigration"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { LPC_SPRITESHEET_ANIMATIONS } from "../../src/game/creature/visual/LpcSpritesheetLayout"
import { SpritesheetCreatureVisualDefinition, SvgSpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { createCreatureScene } from "../support/creatureWorld"

void Game

describe("removing Rukia from the migration list (GRI-63)", () => {
    it("the registry still loads, with Rukia on her default LPC sheet and her old portrait", () => {
        expect(RIG_ATLAS_MIGRATIONS.map((migration) => migration.name)).not.toContain("rukia")
        const visual = CreatureVisualRegistry.get("rukia")
        expect(visual).toBeInstanceOf(SpritesheetCreatureVisualDefinition)
        expect(visual).not.toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        expect(visual).not.toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        expect(visual?.textureKey).toBe("rukia")
        expect(characterPortraitPath("rukia")).toBe("portraits/rukia.webp")

        const { scene, anims } = createCreatureScene()
        CharacterRegistry.create("rukia", scene, "rukia-reverted")
        for (const animation of LPC_SPRITESHEET_ANIMATIONS) expect(anims.exists(creatureAnimationKey("rukia", animation.key, "down"))).toBe(true)
        expect(anims.exists(creatureAnimationKey("rukia", "casting", "down"))).toBe(false)
    })

    it("every other character stays registered, and the other migrated characters keep their atlas", () => {
        expect(CharacterRegistry.has("rukia")).toBe(true)
        for (const name of ["dranho", "iago", "arthas", "lizwan"]) expect(CharacterRegistry.has(name), name).toBe(true)
        const characters = RIG_ATLAS_MIGRATIONS.filter((entry) => entry.kind === "character")
        expect(characters.length).toBeGreaterThan(0)
        for (const migration of characters) expect(CreatureVisualRegistry.get(migration.name)).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
    })
})
