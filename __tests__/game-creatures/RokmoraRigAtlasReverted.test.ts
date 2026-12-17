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

/** The real migration list without Rokmora, read through every lookup. */
vi.mock("../../src/game/creature/visual/CreatureVisualMigration", async (importOriginal) => {
    const actual = await importOriginal<typeof import("../../src/game/creature/visual/CreatureVisualMigration")>()
    const list = actual.RIG_ATLAS_MIGRATIONS.filter((migration) => migration.name !== "rokmora")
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
        characterPortraitPath: (name: string, legacy: ReadonlySet<string> = new Set()) => {
            const migration = rigAtlasMigration(name)
            if (migration?.kind === "character" && !legacy.has(name)) return actual.rigPortraitPath(name)
            return actual.legacyPortraitPath(name)
        },
    }
})

import { Game } from "../../src/game/scenes/Game"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { characterPortraitPath, RIG_ATLAS_MIGRATIONS } from "../../src/game/creature/visual/CreatureVisualMigration"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { rigAtlasVisualOrSvg } from "../../src/game/creature/visual/migratedCreatureVisual"
import { SvgSpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"

void Game

describe("reverting Rokmora for good (GRI-70)", () => {
    it("the registry loads and registers Rokmora with its SVG sheet again", () => {
        expect(CharacterRegistry.getAllRegistered()).toContain("rokmora")
        const visual = CreatureVisualRegistry.get("rokmora")
        expect(visual).toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        expect(visual?.textureKey).toBe("rokmora")
        expect(rigAtlasVisualOrSvg("rokmora")).toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        expect(characterPortraitPath("rokmora")).toBe("portraits/rokmora.webp")
    })

    it("every creature still listed keeps its rig atlas", () => {
        expect(RIG_ATLAS_MIGRATIONS.length).toBeGreaterThan(0)
        for (const { name } of RIG_ATLAS_MIGRATIONS) expect(CreatureVisualRegistry.get(name), name).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
    })
})
