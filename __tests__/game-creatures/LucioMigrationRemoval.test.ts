import { describe, expect, it, vi } from "vitest"

// GRI-79: reverting Lucio for good is removing his `RIG_ATLAS_MIGRATIONS` entry and nothing else. The
// character registry is loaded exactly as the game loads it, with that entry removed: Lucio goes back to
// his standard SVG sheet and portrait, and every other migrated creature keeps its atlas.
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
 * Only the input data changes: Lucio's entry is removed from the real `RIG_ATLAS_MIGRATIONS` before
 * anything reads it, and every selector (`rigAtlasMigration`, `creatureVisualChoice`,
 * `characterPortraitPath`, `rigAtlasVisualOrDefault`) runs as the game runs it.
 */
vi.mock("../../src/game/creature/visual/CreatureVisualMigration", async (importOriginal) => {
    const actual = await importOriginal<typeof import("../../src/game/creature/visual/CreatureVisualMigration")>()
    const list = actual.RIG_ATLAS_MIGRATIONS as RigAtlasMigration[]
    const index = list.findIndex((migration) => migration.name === "lucio")
    if (index < 0) throw new Error("Lucio is not in RIG_ATLAS_MIGRATIONS")
    list.splice(index, 1)
    return actual
})

import { Game } from "../../src/game/scenes/Game"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { characterPortraitPath, RIG_ATLAS_MIGRATIONS, type RigAtlasMigration } from "../../src/game/creature/visual/CreatureVisualMigration"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { SpritesheetCreatureVisualDefinition, SvgSpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { SVG_SPRITESHEET_ANIMATIONS, SVG_SPRITESHEET_IMPACT_FRAMES } from "../../src/game/creature/visual/SvgSpritesheetLayout"
import { createCreatureScene } from "../support/creatureWorld"

void Game

describe("removing Lucio from the migration list (GRI-79)", () => {
    it("the registry still loads, with Lucio on his SVG sheet, its attack timing and his old portrait", () => {
        expect(RIG_ATLAS_MIGRATIONS.map((migration) => migration.name)).not.toContain("lucio")
        const visual = CreatureVisualRegistry.get("lucio")
        expect(visual).toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        expect(visual).not.toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        expect(visual?.textureKey).toBe("lucio")
        // The real selector, with an empty legacy choice: only the missing entry sends Lucio back.
        expect(characterPortraitPath("lucio", new Set())).toBe("portraits/lucio.webp")
        expect(characterPortraitPath("dranho", new Set())).toBe("portraits/dranho-rig.webp")

        const { scene, anims } = createCreatureScene()
        const lucio = CharacterRegistry.create("lucio", scene, "lucio-reverted")
        for (const action of ["attacking1", "attacking2"] as const) {
            const row = SVG_SPRITESHEET_ANIMATIONS.find(({ key }) => key === action)!
            expect(anims.get(creatureAnimationKey("lucio", action, "down")).frames).toHaveLength(row.usedFramesPerRow)
            expect(lucio.getAttackAnimationImpactFrame(action)).toBe(SVG_SPRITESHEET_IMPACT_FRAMES[action])
        }
    })

    it("every other migrated character keeps its atlas", () => {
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
