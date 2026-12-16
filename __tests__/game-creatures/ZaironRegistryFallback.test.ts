import { describe, expect, it, vi } from "vitest"

// Reverting Zairon for good removes his entry from RIG_ATLAS_MIGRATIONS: the character registry must
// still load and register his LPC sheet.
const phaser = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    ;(globalThis as Record<string, unknown>).Phaser = runtime
    return { runtime }
})

vi.mock("phaser", () =>
    new Proxy(
        { __esModule: true },
        {
            get: (target, key) => (key === "default" ? phaser.runtime : key in target ? Reflect.get(target, key) : phaser.runtime[key]),
            has: () => true,
        }
    )
)

vi.mock("../../src/game/creature/visual/CreatureVisualMigration", async (importOriginal) => {
    const actual = await importOriginal<typeof import("../../src/game/creature/visual/CreatureVisualMigration")>()
    const migrations = actual.RIG_ATLAS_MIGRATIONS.filter((migration) => migration.name !== "zairon")
    return {
        ...actual,
        RIG_ATLAS_MIGRATIONS: migrations,
        rigAtlasMigration: (name: string) => migrations.find((migration) => migration.name === name),
    }
})

import { Game } from "../../src/game/scenes/Game"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { SpritesheetCreatureVisualDefinition, SvgSpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"

void Game

describe("Zairon without a rig atlas migration", () => {
    it("the registry loads and registers his legacy LPC visual", () => {
        expect(CharacterRegistry.has("zairon")).toBe(true)
        const visual = CreatureVisualRegistry.get("zairon")
        expect(visual).toBeInstanceOf(SpritesheetCreatureVisualDefinition)
        expect(visual).not.toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        expect(visual).not.toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        expect(visual?.textureKey).toBe("zairon")
        // The other migrated characters keep their atlas.
        expect(CreatureVisualRegistry.get("dranho")).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
    })
})
