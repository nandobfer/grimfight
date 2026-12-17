import { describe, expect, it, vi } from "vitest"

// GRI-54: reverting Grok for good is removing his `RIG_ATLAS_MIGRATIONS` entry and nothing else.
// The real migration module is loaded with that one line removed from its source (every lookup, the
// visual choice and the portrait choice run unchanged), and the character registry loads through it
// exactly as the game does: it must register Grok on his default LPC sheet with his old portrait and
// keep every other migration.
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

/** The real module, from its own source without Grok's entry (the source as is once the entry is gone). */
vi.mock("../../src/game/creature/visual/CreatureVisualMigration", async () => {
    const { mkdtempSync, readFileSync, rmSync, writeFileSync } = await import("node:fs")
    const { tmpdir } = await import("node:os")
    const { join } = await import("node:path")
    const source = readFileSync(join(process.cwd(), "src/game/creature/visual/CreatureVisualMigration.ts"), "utf8")
    const reverted = source.replace(/^[ \t]*\{ name: "grok",[^\n]*\},?[ \t]*\n/m, "")
    if (/name: "grok"/.test(reverted)) throw new Error("Grok's migration entry was not removed from the source")
    const directory = mkdtempSync(join(tmpdir(), "gri54-removal-"))
    const file = join(directory, "CreatureVisualMigration.ts")
    try {
        writeFileSync(file, reverted)
        // Loaded before the copy is removed: the module stays in memory for the whole test file.
        return await import(/* @vite-ignore */ file)
    } finally {
        rmSync(directory, { recursive: true, force: true })
    }
})

import { Game } from "../../src/game/scenes/Game"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { characterPortraitPath, RIG_ATLAS_MIGRATIONS } from "../../src/game/creature/visual/CreatureVisualMigration"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { LPC_SPRITESHEET_ANIMATIONS } from "../../src/game/creature/visual/LpcSpritesheetLayout"
import { SpritesheetCreatureVisualDefinition, SvgSpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { createCreatureScene } from "../support/creatureWorld"
import { textureVisuals } from "../support/textureVisuals"

void Game

describe("removing Grok from the migration list (GRI-54)", () => {
    it("the registry still loads, with Grok on his default LPC sheet and his old portrait", () => {
        expect(RIG_ATLAS_MIGRATIONS.map((migration) => migration.name)).not.toContain("grok")
        const visual = CreatureVisualRegistry.get("grok")
        expect(visual).toBeInstanceOf(SpritesheetCreatureVisualDefinition)
        expect(visual).not.toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        expect(visual).not.toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        expect(visual?.textureKey).toBe("grok")
        expect(characterPortraitPath("grok")).toBe("portraits/grok.webp")

        const { scene, anims } = createCreatureScene()
        CharacterRegistry.create("grok", scene, "grok-reverted")
        for (const animation of LPC_SPRITESHEET_ANIMATIONS) expect(anims.exists(creatureAnimationKey("grok", animation.key, "down"))).toBe(true)
        expect(anims.exists(creatureAnimationKey("grok", "casting", "down"))).toBe(false)
    })

    it("every other character stays registered, and the other migrated characters keep their atlas", () => {
        expect(CharacterRegistry.has("grok")).toBe(true)
        for (const name of ["dranho", "iago", "arthas", "lizwan"]) expect(CharacterRegistry.has(name), name).toBe(true)
        const characters = RIG_ATLAS_MIGRATIONS.filter((entry) => entry.kind === "character")
        expect(characters.length).toBeGreaterThan(0)
        for (const migration of characters) {
            for (const visual of textureVisuals(CreatureVisualRegistry.get(migration.name))) expect(visual, migration.name).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        }
    })
})
