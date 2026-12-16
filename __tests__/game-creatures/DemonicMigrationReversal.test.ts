import { describe, expect, it, vi } from "vitest"

// GRI-46: reverting the demonic for good is removing its entry from RIG_ATLAS_MIGRATIONS. The
// registry then gives it back its LPC sheet, while the other migrated creatures keep their atlas.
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

vi.mock("../../src/game/creature/visual/CreatureVisualMigration", async (importOriginal) => {
    const original = await importOriginal<typeof import("../../src/game/creature/visual/CreatureVisualMigration")>()
    const migrations = original.RIG_ATLAS_MIGRATIONS.filter((migration) => migration.name !== "demonic")
    return {
        ...original,
        RIG_ATLAS_MIGRATIONS: migrations,
        rigAtlasMigration: (name: string) => migrations.find((migration) => migration.name === name),
        pageLegacyCreatureVisuals: () => new Set<string>(),
    }
})

// The scene first, as the game loads it: the registries import creature classes that extend it.
import "../../src/game/scenes/Game"
import "../../src/game/creature/monsters/MonsterRegistry"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { SpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"

describe("demonic removed from the migration list", () => {
    it("registers its LPC sheet again and keeps the zombie on its atlas", () => {
        const demonic = CreatureVisualRegistry.get("demonic")
        expect(demonic).toBeInstanceOf(SpritesheetCreatureVisualDefinition)
        expect(demonic).not.toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        expect(demonic?.textureKey).toBe("demonic")
        expect(CreatureVisualRegistry.get("zombie")).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
    })
})
