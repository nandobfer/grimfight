import { describe, expect, it, vi } from "vitest"

// Reverting Lalatina for good (GRI-66): the documented reversal removes only her entry from
// RIG_ATLAS_MIGRATIONS. The registries are loaded after the entry is gone, as on a page load with
// that edit, on the Phaser runtime stub.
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

import { characterPortraitPath, RIG_ATLAS_MIGRATIONS, rigAtlasMigration, type RigAtlasMigration } from "../../src/game/creature/visual/CreatureVisualMigration"
import { LALATINA_ATTACK_SHEET } from "../../src/game/creature/visual/LegacyAttackSheets"
import { textureVisuals } from "../support/textureVisuals"

const removed = "lalatina"
const entries = RIG_ATLAS_MIGRATIONS as RigAtlasMigration[]
// The other migrations, captured before the mutation: each must stay on its atlas.
const others = entries.map(({ name }) => name).filter((name) => name !== removed)
const index = entries.findIndex((migration) => migration.name === removed)
// When the entry was already removed for good, there is nothing to take out (never splice -1).
if (index >= 0) entries.splice(index, 1)

const { CharacterRegistry } = await import("../../src/game/creature/CharacterRegistry")
const { CreatureVisualRegistry } = await import("../../src/game/creature/visual/CreatureVisualRegistry")
const { JsonAtlasCreatureVisualDefinition } = await import("../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition")
const { SpritesheetCreatureVisualDefinition, SvgSpritesheetCreatureVisualDefinition } = await import("../../src/game/creature/visual/SpritesheetCreatureVisualDefinition")
const { creatureAnimationKey } = await import("../../src/game/creature/visual/CreatureAnimationLibrary")
const { createCreatureScene } = await import("../support/creatureWorld")
await import("../../src/game/scenes/Game")

describe("removing Lalatina from RIG_ATLAS_MIGRATIONS reverts her for good", () => {
    it("registers her LPC sheet with her attack sheet, with no other edit", () => {
        expect(rigAtlasMigration(removed)).toBeUndefined()
        const visual = CreatureVisualRegistry.get(removed)
        expect(visual).toBeInstanceOf(SpritesheetCreatureVisualDefinition)
        expect(visual).not.toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)

        const load = { atlas: vi.fn(), json: vi.fn(), spritesheet: vi.fn() }
        visual!.preload({ load } as unknown as Phaser.Scene)
        expect(load.atlas).not.toHaveBeenCalled()
        expect(load.spritesheet).toHaveBeenCalledWith(removed, expect.stringContaining(`spritesheets/characters/${removed}.png`), expect.objectContaining({ frameWidth: 64 }))
        expect(load.spritesheet).toHaveBeenCalledWith(LALATINA_ATTACK_SHEET.textureKey, expect.stringContaining(LALATINA_ATTACK_SHEET.path), { frameWidth: LALATINA_ATTACK_SHEET.frameSize })
    })

    it("plays the legacy attack sheet again and shows the legacy portrait", () => {
        const { scene, anims } = createCreatureScene()
        const lalatina = CharacterRegistry.create(removed, scene, "reverted")
        expect(lalatina.getAttackingAnimation()).toBe(LALATINA_ATTACK_SHEET.action)
        expect(lalatina.getAttackAnimationImpactFrame(LALATINA_ATTACK_SHEET.action)).toBe(LALATINA_ATTACK_SHEET.impactFrame)
        expect(anims.get(creatureAnimationKey(removed, LALATINA_ATTACK_SHEET.action, "down")).frames[0].textureKey).toBe(LALATINA_ATTACK_SHEET.textureKey)
        expect(anims.exists(creatureAnimationKey(removed, "attacking1", "down"))).toBe(false)
        expect(characterPortraitPath(removed, new Set())).toBe(`portraits/${removed}.webp`)
    })

    it("keeps every other migrated creature on its atlas", () => {
        expect(others.length).toBeGreaterThan(0)
        expect(RIG_ATLAS_MIGRATIONS.map(({ name }) => name)).toEqual(others)
        for (const name of others) {
            for (const visual of textureVisuals(CreatureVisualRegistry.get(name))) expect(visual, name).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        }
    })
})
