import { describe, expect, it, vi } from "vitest"

// GRI-81: reverting Antonio for good is removing his `RIG_ATLAS_MIGRATIONS` entry and nothing else. The
// character registry is loaded exactly as the game loads it, with that entry removed: Antonio is back on
// his legacy SVG sheet and portrait, and the rest of the catalog is untouched.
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
 * The migration list without the Antonio entry. The entry is taken out of the real list, so every real
 * function of the module (`rigAtlasMigration`, `creatureVisualChoice`, `characterPortraitPath`, the one
 * `CharacterAvatar` calls) runs unchanged over the trimmed list; only the stored choice is fixed (none).
 */
vi.mock("../../src/game/creature/visual/CreatureVisualMigration", async (importOriginal) => {
    const actual = await importOriginal<typeof import("../../src/game/creature/visual/CreatureVisualMigration")>()
    // Vitest isolates this module per file. Keep the real resolvers' closed-over list in sync.
    const list = actual.RIG_ATLAS_MIGRATIONS as RigAtlasMigration[]
    const withoutAntonio = list.filter(({ name }) => name !== "antonio")
    list.splice(0, list.length, ...withoutAntonio)
    return { ...actual, loadLegacyCreatureVisuals: () => new Set<string>(), pageLegacyCreatureVisuals: () => new Set<string>() }
})

import { Game } from "../../src/game/scenes/Game"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { characterPortraitPath, RIG_ATLAS_MIGRATIONS, type RigAtlasMigration } from "../../src/game/creature/visual/CreatureVisualMigration"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { SvgSpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { SVG_SPRITESHEET_ANIMATIONS, SVG_SPRITESHEET_IMPACT_FRAMES } from "../../src/game/creature/visual/SvgSpritesheetLayout"
import { createCreatureScene } from "../support/creatureWorld"
import { textureVisuals } from "../support/textureVisuals"

void Game

describe("removing Antonio from the migration list (GRI-81)", () => {
    it("the registry still loads, with Antonio on his legacy SVG sheet", () => {
        expect(RIG_ATLAS_MIGRATIONS.map((migration) => migration.name)).not.toContain("antonio")
        const visual = CreatureVisualRegistry.get("antonio")
        expect(visual).toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        expect(visual).not.toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        expect(visual?.textureKey).toBe("antonio")

        const load = { spritesheet: vi.fn(), atlas: vi.fn(), json: vi.fn(), svg: vi.fn() }
        const { scene, anims } = createCreatureScene({ load })
        CharacterRegistry.preloadVisuals(scene)
        expect(load.spritesheet).toHaveBeenCalledWith("antonio", expect.stringMatching(/^spritesheets\/characters\/antonio\.svg(?:\?|$)/), expect.objectContaining({ frameWidth: 64 }))
        expect(load.atlas.mock.calls.some(([key]) => key === "antonio")).toBe(false)
        expect(load.json.mock.calls.some(([key]) => key === "antonio-atlas-data")).toBe(false)
        const antonio = CharacterRegistry.create("antonio", scene, "antonio-reverted")
        for (const animation of SVG_SPRITESHEET_ANIMATIONS) {
            expect(anims.get(creatureAnimationKey("antonio", animation.key, "down")).frames).toHaveLength(animation.usedFramesPerRow)
        }
        for (const action of ["attacking1", "attacking2"] as const) expect(antonio.getAttackAnimationImpactFrame(action)).toBe(SVG_SPRITESHEET_IMPACT_FRAMES[action])
    })

    it("shows his legacy portrait again", () => {
        expect(characterPortraitPath("antonio", new Set())).toBe("portraits/antonio.webp")
    })

    it("the other migrated characters keep their atlas", () => {
        for (const migration of RIG_ATLAS_MIGRATIONS.filter((entry) => entry.kind === "character")) {
            for (const visual of textureVisuals(CreatureVisualRegistry.get(migration.name))) expect(visual, migration.name).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        }
        expect(CharacterRegistry.getAllRegistered()).toContain("antonio")
    })
})
