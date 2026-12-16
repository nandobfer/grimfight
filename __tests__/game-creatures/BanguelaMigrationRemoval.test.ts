import { describe, expect, it, vi } from "vitest"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

// GRI-59: reverting Banguela for good is removing his `RIG_ATLAS_MIGRATIONS` entry and nothing else.
// The character registry and the avatar are loaded here exactly as the game loads them, with that
// entry removed: Banguela must play his LPC sheet with his own rows again and show his old portrait.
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
 * Only the entry is removed, from the real list, before anything reads it: every function of the
 * module (`rigAtlasMigration`, `characterPortraitPath`, `migratedCreatureVisual`...) is the production
 * one and sees the list as it would be after the edit. Nothing else is replaced.
 */
vi.mock("../../src/game/creature/visual/CreatureVisualMigration", async (importOriginal) => {
    const actual = await importOriginal<typeof import("../../src/game/creature/visual/CreatureVisualMigration")>()
    const list = actual.RIG_ATLAS_MIGRATIONS as unknown as { name: string }[]
    const index = list.findIndex((migration) => migration.name === "banguela")
    // Already absent when the entry has really been deleted: the test then checks the edited list as is.
    if (index >= 0) list.splice(index, 1)
    return actual
})

import { Game } from "../../src/game/scenes/Game"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import type { Character } from "../../src/game/creature/character/Character"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import {
    RIG_ATLAS_MIGRATIONS,
    characterPortraitPath,
    legacyPortraitPath,
    legacyVisualPath,
    rigAtlasMigration,
    rigPortraitPath,
} from "../../src/game/creature/visual/CreatureVisualMigration"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { LPC_SHOOT_CAST, LPC_SPELLCAST_ATTACK } from "../../src/game/creature/visual/LpcSpritesheetLayout"
import { SpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { CREATURE_RIGS } from "../../scripts/creature-rig/creatures"
import { createCreatureScene } from "../support/creatureWorld"

void Game

describe("removing Banguela from the migration list (GRI-59)", () => {
    it("the registry still loads, with Banguela on his default LPC sheet and his own rows", () => {
        expect(RIG_ATLAS_MIGRATIONS.map((migration) => migration.name)).not.toContain("banguela")
        const visual = CreatureVisualRegistry.get("banguela")
        expect(visual).toBeInstanceOf(SpritesheetCreatureVisualDefinition)
        expect(visual).not.toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        expect(visual?.textureKey).toBe("banguela")

        const { scene, anims } = createCreatureScene()
        const banguela = CharacterRegistry.create("banguela", scene, "banguela-removed") as Character
        expect(anims.get(creatureAnimationKey("banguela", LPC_SPELLCAST_ATTACK.key, "down")).frames).toHaveLength(LPC_SPELLCAST_ATTACK.usedFramesPerRow)
        expect(anims.get(creatureAnimationKey("banguela", LPC_SHOOT_CAST.key, "down")).frames).toHaveLength(LPC_SHOOT_CAST.usedFramesPerRow)
        expect(anims.exists(creatureAnimationKey("banguela", "attacking1", "down"))).toBe(false)
        expect(banguela.getAttackingAnimation()).toBe(LPC_SPELLCAST_ATTACK.key)
        expect(banguela.getAttackAnimationImpactFrame(LPC_SPELLCAST_ATTACK.key)).toBe(LPC_SPELLCAST_ATTACK.impactFrame)
    })

    it("the avatar shows the legacy portrait, which never left public/", () => {
        // The production selector, with the choice of the page load and with any stored choice.
        expect(rigAtlasMigration("banguela")).toBeUndefined()
        expect(characterPortraitPath("banguela")).toBe(legacyPortraitPath("banguela"))
        expect(characterPortraitPath("banguela", new Set())).toBe(legacyPortraitPath("banguela"))
        expect(characterPortraitPath("banguela", new Set(["banguela"]))).toBe(legacyPortraitPath("banguela"))
        expect(characterPortraitPath("banguela", new Set())).not.toBe(rigPortraitPath("banguela"))
        // The avatar takes its image from that selector (no React rendering in this suite).
        const avatar = readFileSync(join(process.cwd(), "src/ui/CharacterSheet/CharacterAvatar.tsx"), "utf8")
        expect(avatar).toContain("characterPortraitPath(props.name)")
        expect(existsSync(join(process.cwd(), "public/assets", legacyPortraitPath("banguela")))).toBe(true)
        expect(existsSync(join(process.cwd(), "public/assets", legacyVisualPath({ name: "banguela", kind: "character", legacy: "lpc" })))).toBe(true)
    })

    it("every other character stays registered, and the other migrated creatures keep their atlas", () => {
        const names = CharacterRegistry.getAllRegistered()
        for (const name of ["banguela", "dranho", "iago", "megumin", "jadis"]) expect(names, name).toContain(name)
        for (const migration of RIG_ATLAS_MIGRATIONS) expect(CreatureVisualRegistry.get(migration.name), migration.name).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        // The exporter keeps Banguela: its atlas stays reproducible and can be enabled again.
        expect(CREATURE_RIGS.map((entry) => entry.name)).toContain("banguela")
    })
})
