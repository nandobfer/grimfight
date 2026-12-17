import { describe, expect, it, vi } from "vitest"

// GRI-70: reverting Rokmora for good is removing its `RIG_ATLAS_MIGRATIONS` entry. The registry keeps
// loading, Rokmora plays its SVG sheet (and old portrait) again and every other migrated creature
// keeps its atlas.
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

/**
 * Only the catalog changes: Rokmora's entry is removed from the real `RIG_ATLAS_MIGRATIONS` before any
 * registry reads it, and every lookup (`rigAtlasMigration`, `creatureVisualChoice`,
 * `characterPortraitPath`) is the real one reading that list.
 */
vi.mock("../../src/game/creature/visual/CreatureVisualMigration", async (importOriginal) => {
    const actual = await importOriginal<typeof import("../../src/game/creature/visual/CreatureVisualMigration")>()
    const list = actual.RIG_ATLAS_MIGRATIONS as RigAtlasMigration[]
    const index = list.findIndex((migration) => migration.name === "rokmora")
    if (index >= 0) list.splice(index, 1)
    return actual
})

import { Game } from "../../src/game/scenes/Game"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { characterPortraitPath, RIG_ATLAS_MIGRATIONS, rigAtlasMigration, type RigAtlasMigration } from "../../src/game/creature/visual/CreatureVisualMigration"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { rigAtlasVisualOrSvg } from "../../src/game/creature/visual/migratedCreatureVisual"
import { SpritesheetCreatureVisualDefinition, SvgSpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"

void Game

describe("reverting Rokmora for good (GRI-70)", () => {
    it("the registry loads and registers Rokmora with its SVG sheet again", () => {
        expect(rigAtlasMigration("rokmora")).toBeUndefined()
        expect(CharacterRegistry.getAllRegistered()).toContain("rokmora")
        const visual = CreatureVisualRegistry.get("rokmora")
        expect(visual).toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        expect(visual?.textureKey).toBe("rokmora")
        expect(rigAtlasVisualOrSvg("rokmora")).toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        // The real portrait rule, with no legacy choice saved: an unlisted character shows its old portrait.
        expect(characterPortraitPath("rokmora", new Set())).toBe("portraits/rokmora.webp")
    })

    it("every creature still listed keeps its rig atlas", () => {
        expect(RIG_ATLAS_MIGRATIONS.length).toBeGreaterThan(0)
        for (const { name } of RIG_ATLAS_MIGRATIONS) {
            const visual = CreatureVisualRegistry.get(name)
            // Their atlas (Helyna's wraps it with her forms), never a legacy sheet.
            expect(visual, name).toBeDefined()
            expect(visual, name).not.toBeInstanceOf(SpritesheetCreatureVisualDefinition)
            expect(visual, name).not.toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        }
        expect(CreatureVisualRegistry.get("dranho")).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
    })
})
