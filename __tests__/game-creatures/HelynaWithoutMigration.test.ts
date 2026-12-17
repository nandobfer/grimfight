import { describe, expect, it, vi } from "vitest"

// Helyna reverted for good (GRI-56): her entry leaves RIG_ATLAS_MIGRATIONS. The registry must still
// load, and she must boot with her portrait and both animal forms from the LPC sheets.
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

// Remove the entry before any registry module evaluates (the registries read the list on load).
// After a reversal for good the entry is already gone: then nothing is removed and the same cases run.
const migrations = await import("../../src/game/creature/visual/CreatureVisualMigration")
const list = migrations.RIG_ATLAS_MIGRATIONS as migrations.RigAtlasMigration[]
const original = list.map((migration) => migration.name)
const index = list.findIndex((migration) => migration.name === "helyna")
const removed = index >= 0 ? list.splice(index, 1)[0] : undefined

const { Game } = await import("../../src/game/scenes/Game")
const { CharacterRegistry } = await import("../../src/game/creature/CharacterRegistry")
const { CreatureVisualRegistry } = await import("../../src/game/creature/visual/CreatureVisualRegistry")
const { ShapeshiftCreatureVisualDefinition } = await import("../../src/game/creature/visual/ShapeshiftCreatureVisualDefinition")
const { creatureAnimationKey } = await import("../../src/game/creature/visual/CreatureAnimationLibrary")
const { HELYNA_FORM_TEXTURES } = await import("../../src/game/creature/classes/HelynaForms")
const { createCreatureScene } = await import("../support/creatureWorld")
type Helyna = import("../../src/game/creature/classes/Helyna").Helyna

void Game

describe("Helyna without a rig migration entry", () => {
    it.runIf(removed)("owns the same forms her migration entry lists, while she is migrated", () => {
        expect(removed!.forms).toEqual(HELYNA_FORM_TEXTURES)
    })

    it("removes only Helyna from the migration list", () => {
        expect(list.map((migration) => migration.name)).toEqual(original.filter((name) => name !== "helyna"))
    })

    it("registers the full LPC visual: her sheet and both forms", () => {
        expect(migrations.rigAtlasMigration("helyna")).toBeUndefined()
        const visual = CreatureVisualRegistry.get("helyna")
        expect(visual).toBeInstanceOf(ShapeshiftCreatureVisualDefinition)

        const spritesheet = vi.fn()
        const atlas = vi.fn()
        visual!.preload({ load: { spritesheet, atlas, json: vi.fn() } } as unknown as Phaser.Scene)
        expect(atlas).not.toHaveBeenCalled()
        for (const texture of ["helyna", ...HELYNA_FORM_TEXTURES]) {
            expect(spritesheet).toHaveBeenCalledWith(texture, expect.stringContaining(`spritesheets/characters/${texture}.png`), expect.any(Object))
        }
        expect(spritesheet).toHaveBeenCalledTimes(1 + HELYNA_FORM_TEXTURES.length)
    })

    it("shows the legacy portrait", () => {
        expect(migrations.characterPortraitPath("helyna", new Set())).toBe(migrations.legacyPortraitPath("helyna"))
    })

    it("boots and plays both transformations with their own textures and animations", () => {
        const { scene, anims } = createCreatureScene()
        const helyna = CharacterRegistry.create("helyna", scene, "helyna-no-migration") as Helyna
        helyna.refreshStats()
        const scale = helyna.scale
        const texture = vi.fn(() => helyna)
        Object.assign(helyna, { setTexture: texture })
        const shift = Reflect.get(helyna, "shapeshift").bind(helyna) as (form: string, multiplier: number) => void
        const revert = Reflect.get(helyna, "returnToHuman").bind(helyna) as () => void

        for (const form of ["bear", "cat"] as const) {
            const key = `druid_${form}`
            for (const direction of ["up", "left", "down", "right"]) {
                for (const action of ["idle", "walking", "attacking1", "attacking2"]) expect(anims.exists(creatureAnimationKey(key, action, direction))).toBe(true)
            }
            shift(form, 1)
            expect(texture).toHaveBeenLastCalledWith(key, undefined)
            expect(helyna.getAnimationTextureName()).toBe(key)
            expect(helyna.scale).toBeCloseTo(scale * (form === "bear" ? 1.5 : 1))
            revert()
            expect(texture).toHaveBeenLastCalledWith("helyna", undefined)
            expect(helyna.scale).toBeCloseTo(scale)
        }
    })
})
