import { describe, expect, it, vi } from "vitest"

// GRI-74: reverting Melisandre for good is removing her `RIG_ATLAS_MIGRATIONS` entry and nothing else. The
// character registry is loaded exactly as the game loads it, with that entry removed: Melisandre is back on
// her legacy SVG sheet and portrait, and the rest of the catalog is untouched.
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
 * The migration list without the Melisandre entry. The entry is taken out of the real list, so every real
 * function of the module (`rigAtlasMigration`, `creatureVisualChoice`, `characterPortraitPath`, the one
 * `CharacterAvatar` calls) runs unchanged over the trimmed list; only the stored choice is fixed (none).
 */
vi.mock("../../src/game/creature/visual/CreatureVisualMigration", async (importOriginal) => {
    const actual = await importOriginal<typeof import("../../src/game/creature/visual/CreatureVisualMigration")>()
    const list = actual.RIG_ATLAS_MIGRATIONS as unknown as { name: string }[]
    const index = list.findIndex((migration) => migration.name === "melisandre")
    if (index < 0) throw new Error("melisandre is not in RIG_ATLAS_MIGRATIONS")
    list.splice(index, 1)
    return { ...actual, loadLegacyCreatureVisuals: () => new Set<string>(), pageLegacyCreatureVisuals: () => new Set<string>() }
})

import { Game } from "../../src/game/scenes/Game"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { characterPortraitPath, RIG_ATLAS_MIGRATIONS } from "../../src/game/creature/visual/CreatureVisualMigration"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { SvgSpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { SVG_SPRITESHEET_ANIMATIONS, SVG_SPRITESHEET_IMPACT_FRAMES } from "../../src/game/creature/visual/SvgSpritesheetLayout"
import { createCreatureScene } from "../support/creatureWorld"
import { textureVisuals } from "../support/textureVisuals"

void Game

describe("removing Melisandre from the migration list (GRI-74)", () => {
    it("the registry still loads, with Melisandre on her legacy SVG sheet", () => {
        expect(RIG_ATLAS_MIGRATIONS.map((migration) => migration.name)).not.toContain("melisandre")
        const visual = CreatureVisualRegistry.get("melisandre")
        expect(visual).toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        expect(visual).not.toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        expect(visual?.textureKey).toBe("melisandre")

        const { scene, anims } = createCreatureScene()
        const melisandre = CharacterRegistry.create("melisandre", scene, "melisandre-reverted")
        for (const animation of SVG_SPRITESHEET_ANIMATIONS) {
            expect(anims.get(creatureAnimationKey("melisandre", animation.key, "down")).frames).toHaveLength(animation.usedFramesPerRow)
        }
        for (const action of ["attacking1", "attacking2"] as const) expect(melisandre.getAttackAnimationImpactFrame(action)).toBe(SVG_SPRITESHEET_IMPACT_FRAMES[action])
    })

    it("shows her legacy portrait again", () => {
        expect(characterPortraitPath("melisandre", new Set())).toBe("portraits/melisandre.webp")
    })

    it("the other migrated characters keep their atlas", () => {
        for (const migration of RIG_ATLAS_MIGRATIONS.filter((entry) => entry.kind === "character")) {
            for (const visual of textureVisuals(CreatureVisualRegistry.get(migration.name))) expect(visual, migration.name).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        }
        expect(CharacterRegistry.getAllRegistered()).toContain("melisandre")
    })
})
