import { describe, expect, it, vi } from "vitest"

// GRI-64: reverting Ymir for good is removing his `RIG_ATLAS_MIGRATIONS` entry and nothing else.
// The character registry is loaded here exactly as the game loads it, with that entry removed: it
// must still load, register Ymir on his default LPC sheet and register every other character.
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

/** The migration list without the Ymir entry; every lookup goes through the trimmed list. */
vi.mock("../../src/game/creature/visual/CreatureVisualMigration", async (importOriginal) => {
    const actual = await importOriginal<typeof import("../../src/game/creature/visual/CreatureVisualMigration")>()
    const list = actual.RIG_ATLAS_MIGRATIONS.filter((migration) => migration.name !== "ymir")
    const rigAtlasMigration = (name: string) => list.find((migration) => migration.name === name)
    return {
        ...actual,
        RIG_ATLAS_MIGRATIONS: list,
        rigAtlasMigration,
        loadLegacyCreatureVisuals: () => new Set<string>(),
        pageLegacyCreatureVisuals: () => new Set<string>(),
        creatureVisualChoice: (name: string, legacy: ReadonlySet<string> = new Set()) => {
            if (!rigAtlasMigration(name)) throw new Error(`"${name}" is not a creature migrated to a rig atlas`)
            return legacy.has(name) ? "legacy" : "atlas"
        },
    }
})

import { Game } from "../../src/game/scenes/Game"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { RIG_ATLAS_MIGRATIONS } from "../../src/game/creature/visual/CreatureVisualMigration"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { LPC_SPRITESHEET_ANIMATIONS } from "../../src/game/creature/visual/LpcSpritesheetLayout"
import { SpritesheetCreatureVisualDefinition, SvgSpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { createCreatureScene } from "../support/creatureWorld"
import { textureVisuals } from "../support/textureVisuals"

void Game

describe("removing Ymir from the migration list (GRI-64)", () => {
    it("the registry still loads, with Ymir on his default LPC sheet", () => {
        expect(RIG_ATLAS_MIGRATIONS.map((migration) => migration.name)).not.toContain("ymir")
        const visual = CreatureVisualRegistry.get("ymir")
        expect(visual).toBeInstanceOf(SpritesheetCreatureVisualDefinition)
        expect(visual).not.toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        expect(visual).not.toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        expect(visual?.textureKey).toBe("ymir")

        const { scene, anims } = createCreatureScene()
        CharacterRegistry.create("ymir", scene, "ymir-reverted")
        for (const animation of LPC_SPRITESHEET_ANIMATIONS) expect(anims.exists(creatureAnimationKey("ymir", animation.key, "down"))).toBe(true)
        expect(anims.exists(creatureAnimationKey("ymir", "casting", "down"))).toBe(false)
    })

    it("every other character stays registered, and the other migrated characters keep their atlas", () => {
        const names = CharacterRegistry.getAllRegistered()
        for (const name of ["ymir", "dranho", "iago", "rukia", "chichi", "edno"]) expect(names, name).toContain(name)
        for (const migration of RIG_ATLAS_MIGRATIONS.filter((entry) => entry.kind === "character")) {
            for (const visual of textureVisuals(CreatureVisualRegistry.get(migration.name))) expect(visual, migration.name).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        }
    })
})
