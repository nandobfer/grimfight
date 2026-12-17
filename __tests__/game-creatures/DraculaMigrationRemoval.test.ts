import { describe, expect, it, vi } from "vitest"

// GRI-62: reverting Dracula for good is removing his `RIG_ATLAS_MIGRATIONS` entry and nothing else.
// The character registry is loaded here exactly as the game loads it, with that entry removed: it
// must still load, register Dracula on his default LPC sheet and register every other character.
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

/** The migration list without the Dracula entry; every lookup goes through the trimmed list. */
vi.mock("../../src/game/creature/visual/CreatureVisualMigration", async (importOriginal) => {
    const actual = await importOriginal<typeof import("../../src/game/creature/visual/CreatureVisualMigration")>()
    const list = actual.RIG_ATLAS_MIGRATIONS.filter((migration) => migration.name !== "dracula")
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

import { readdirSync } from "node:fs"
import { join } from "node:path"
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

describe("removing Dracula from the migration list (GRI-62)", () => {
    it("the registry still loads, with Dracula on his default LPC sheet (characters/dracula.png)", () => {
        expect(RIG_ATLAS_MIGRATIONS.map((migration) => migration.name)).not.toContain("dracula")
        const visual = CreatureVisualRegistry.get("dracula")
        expect(visual).toBeInstanceOf(SpritesheetCreatureVisualDefinition)
        expect(visual).not.toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        expect(visual).not.toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        expect(visual?.textureKey).toBe("dracula")

        const loaded: string[] = []
        visual!.preload({ load: { spritesheet: (_key: string, path: string) => loaded.push(path.split("?")[0]) } } as unknown as Phaser.Scene)
        expect(loaded).toEqual(["spritesheets/characters/dracula.png"])

        const { scene, anims } = createCreatureScene()
        CharacterRegistry.create("dracula", scene, "dracula-reverted")
        for (const animation of LPC_SPRITESHEET_ANIMATIONS) expect(anims.exists(creatureAnimationKey("dracula", animation.key, "down"))).toBe(true)
        expect(anims.exists(creatureAnimationKey("dracula", "casting", "down"))).toBe(false)
    })

    it("every other character stays registered, and the other migrated characters keep their atlas", () => {
        const classes = readdirSync(join(process.cwd(), "src/game/creature/classes")).length
        expect(CharacterRegistry.getAllRegistered().length).toBeGreaterThan(0)
        expect(CharacterRegistry.getAllRegistered().length).toBeLessThanOrEqual(classes)
        for (const name of ["dranho", "iago", "rodolfo", "edno", "arthas"]) expect(CharacterRegistry.has(name), name).toBe(true)
        const characters = RIG_ATLAS_MIGRATIONS.filter((entry) => entry.kind === "character")
        expect(characters.length).toBeGreaterThan(0)
        for (const migration of characters) {
            for (const visual of textureVisuals(CreatureVisualRegistry.get(migration.name))) expect(visual, migration.name).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        }
    })
})
