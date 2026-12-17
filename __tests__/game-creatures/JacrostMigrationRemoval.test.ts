import { describe, expect, it, vi } from "vitest"

// GRI-73: reverting Jacrost for good is removing his `RIG_ATLAS_MIGRATIONS` entry and nothing else. The
// character registry is loaded exactly as the game loads it, with that entry removed: Jacrost is back on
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

/** The migration list without the Jacrost entry; every lookup goes through the trimmed list. */
vi.mock("../../src/game/creature/visual/CreatureVisualMigration", async (importOriginal) => {
    const actual = await importOriginal<typeof import("../../src/game/creature/visual/CreatureVisualMigration")>()
    const list = actual.RIG_ATLAS_MIGRATIONS.filter((migration) => migration.name !== "jacrost")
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
        characterPortraitPath: (name: string, legacy: ReadonlySet<string> = new Set()) => {
            const migration = rigAtlasMigration(name)
            if (migration?.kind === "character" && creatureVisualChoice(name, legacy) === "atlas") return actual.rigPortraitPath(name)
            return actual.legacyPortraitPath(name)
        },
    }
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

void Game

describe("removing Jacrost from the migration list (GRI-73)", () => {
    it("the registry still loads, with Jacrost on his legacy SVG sheet", () => {
        expect(RIG_ATLAS_MIGRATIONS.map((migration) => migration.name)).not.toContain("jacrost")
        const visual = CreatureVisualRegistry.get("jacrost")
        expect(visual).toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        expect(visual).not.toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        expect(visual?.textureKey).toBe("jacrost")

        const { scene, anims } = createCreatureScene()
        const jacrost = CharacterRegistry.create("jacrost", scene, "jacrost-reverted")
        for (const animation of SVG_SPRITESHEET_ANIMATIONS) {
            expect(anims.get(creatureAnimationKey("jacrost", animation.key, "down")).frames).toHaveLength(animation.usedFramesPerRow)
        }
        for (const action of ["attacking1", "attacking2"] as const) expect(jacrost.getAttackAnimationImpactFrame(action)).toBe(SVG_SPRITESHEET_IMPACT_FRAMES[action])
    })

    it("shows his legacy portrait again", () => {
        expect(characterPortraitPath("jacrost", new Set())).toBe("portraits/jacrost.webp")
    })

    it("the other migrated characters keep their atlas", () => {
        for (const migration of RIG_ATLAS_MIGRATIONS.filter((entry) => entry.kind === "character")) {
            expect(CreatureVisualRegistry.get(migration.name), migration.name).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        }
        expect(CharacterRegistry.getAllRegistered()).toContain("jacrost")
    })
})
