import { describe, expect, it, vi } from "vitest"

// GRI-77: reverting Clover for good is removing his `RIG_ATLAS_MIGRATIONS` entry and nothing else. The
// character registry is loaded exactly as the game loads it, with that entry removed: Clover goes back
// to clover.svg and his old portrait, and every other migrated creature keeps its atlas.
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

/** Only the input data changes: the entry is removed from the real list before anything reads it. */
vi.mock("../../src/game/creature/visual/CreatureVisualMigration", async (importOriginal) => {
    const actual = await importOriginal<typeof import("../../src/game/creature/visual/CreatureVisualMigration")>()
    const list = actual.RIG_ATLAS_MIGRATIONS as RigAtlasMigration[]
    const index = list.findIndex((migration) => migration.name === "clover")
    if (index < 0) throw new Error("Clover is not in RIG_ATLAS_MIGRATIONS")
    list.splice(index, 1)
    return actual
})

import { Game } from "../../src/game/scenes/Game"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { characterPortraitPath, RIG_ATLAS_MIGRATIONS, type RigAtlasMigration } from "../../src/game/creature/visual/CreatureVisualMigration"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { rigAtlasVisualOrSvg } from "../../src/game/creature/visual/migratedCreatureVisual"
import { ShapeshiftCreatureVisualDefinition } from "../../src/game/creature/visual/ShapeshiftCreatureVisualDefinition"
import { SvgSpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { SVG_SPRITESHEET_ANIMATIONS, SVG_SPRITESHEET_IMPACT_FRAMES } from "../../src/game/creature/visual/SvgSpritesheetLayout"
import { createCreatureScene } from "../support/creatureWorld"

void Game

describe("removing Clover from the migration list (GRI-77)", () => {
    it("the registry still loads, with Clover on clover.svg and his old portrait", () => {
        expect(RIG_ATLAS_MIGRATIONS.map((migration) => migration.name)).not.toContain("clover")
        expect(() => rigAtlasVisualOrSvg("clover")).not.toThrow()
        expect(rigAtlasVisualOrSvg("clover")).toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        const visual = CreatureVisualRegistry.get("clover")
        expect(visual).toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        expect(visual).not.toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        expect(visual?.textureKey).toBe("clover")
        expect(characterPortraitPath("clover", new Set())).toBe("portraits/clover.webp")

        const { scene, anims } = createCreatureScene()
        const clover = CharacterRegistry.create("clover", scene, "clover-reverted")
        for (const action of ["attacking1", "attacking2"] as const) {
            const row = SVG_SPRITESHEET_ANIMATIONS.find((animation) => animation.key === action)!
            expect(anims.get(creatureAnimationKey("clover", action, "down")).frames).toHaveLength(row.usedFramesPerRow)
            expect(clover.getAttackAnimationImpactFrame(action)).toBe(SVG_SPRITESHEET_IMPACT_FRAMES[action])
        }
    })

    it("every other migrated character keeps its atlas", () => {
        for (const migration of RIG_ATLAS_MIGRATIONS.filter((entry) => entry.kind === "character")) {
            const visual = CreatureVisualRegistry.get(migration.name)
            // A character with forms (Helyna) plays its atlas as the main visual of a shapeshift definition.
            expect(visual instanceof ShapeshiftCreatureVisualDefinition ? visual.main : visual, migration.name).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        }
    })
})
