import { afterEach, describe, expect, it, vi } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"

// GRI-54: Grok plays his rig atlas (`characters/grok-rig.*`) in combat next to legacy and migrated
// creatures, keeps the Berserker tint on it, and goes back to `characters/grok.png` with the debug
// menu choice. The attack variant stays the inherited weighted draw, the same with either visual.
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

import { Game } from "../../src/game/scenes/Game"
import type { Character } from "../../src/game/creature/character/Character"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { Barbarian } from "../../src/game/creature/classes/Barbarian"
import type { Creature } from "../../src/game/creature/Creature"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { characterPortraitPath, legacyPortraitPath, rigAtlasMigration, rigAtlasPaths, rigPortraitPath } from "../../src/game/creature/visual/CreatureVisualMigration"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { getJsonAtlasImpactFrames, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { LPC_SPRITESHEET_ANIMATIONS, LPC_SPRITESHEET_DEFAULT_IMPACT_FRAME } from "../../src/game/creature/visual/LpcSpritesheetLayout"
import { migratedCreatureVisual, RIG_ATLAS_INITIAL_FRAME } from "../../src/game/creature/visual/migratedCreatureVisual"
import { SpritesheetCreatureVisualDefinition, SvgSpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { createCombatArena } from "../support/combatArena"
import { createCreatureScene } from "../support/creatureWorld"
import { FakeAnimationManager } from "../support/fakeAnimationManager"
import { permissive } from "../support/phaserRuntimeStub"

void Game

const directions = ["up", "left", "down", "right"] as const
const actions = ["idle", "walking", "attacking1", "attacking2", "casting"] as const

// While Grok is listed in `RIG_ATLAS_MIGRATIONS`; once his entry is removed (reverted for good),
// GrokMigrationRemoval.test.ts covers him instead.
const migration = rigAtlasMigration("grok")
const migrated = Boolean(migration)
const paths = rigAtlasPaths(migration ?? { name: "grok", kind: "character", legacy: "lpc" })
const atlas = JSON.parse(readFileSync(join(process.cwd(), "public/assets", paths.atlasPath), "utf8")) as JsonAtlasData & {
    meta: { feet: { x: number; y: number }; origin: { x: number; y: number }; creature: string; legacy: { path: string; layout: string } }
}

function expectGrokAtlasAnimations(anims: FakeAnimationManager) {
    for (const action of actions) {
        for (const direction of directions) {
            const animation = anims.get(creatureAnimationKey("grok", action, direction))
            expect(animation, `${action} ${direction}`).toBeDefined()
            expect(new Set(animation.frames.map((frame) => frame.textureKey))).toEqual(new Set(["grok"]))
            expect(animation.frames.map((frame) => frame.textureFrame)).toEqual(atlas.animations[`${action}_${direction}`])
        }
    }
}

/** What the Preloader asks Phaser to load for a visual. */
function loadedFiles(visual: { preload(scene: Phaser.Scene): void }) {
    const files: string[] = []
    const load = {
        atlas: (_key: string, texture: string, json: string) => files.push(texture, json),
        json: (_key: string, json: string) => files.push(json),
        spritesheet: (_key: string, sheet: string) => files.push(sheet),
    }
    visual.preload({ load } as unknown as Phaser.Scene)
    return files.map((file) => file.split("?")[0])
}

/** The attack variants a fresh Grok plays for a fixed series of weighted draws, and how the draws were asked. */
function attackSeries(draws: readonly number[]) {
    const { scene } = createCreatureScene()
    const grok = CharacterRegistry.create("grok", scene, "grok-series") as Character
    const pick = vi.spyOn(Phaser.Math.RND, "weightedPick")
    for (const draw of draws) pick.mockReturnValueOnce(draw)
    const variants = draws.map(() => grok.getAttackingAnimation())
    const calls = pick.mock.calls.map((call) => call[0])
    pick.mockRestore()
    return { variants, calls }
}

const DRAWS = [2, 1, 1, 2, 2, 1] as const

afterEach(() => vi.restoreAllMocks())

describe.runIf(migrated)("Grok plays his rig atlas (GRI-54)", () => {
    it("loads the character atlas written next to his LPC sheet, never the sheet itself", () => {
        const visual = CreatureVisualRegistry.get("grok")
        expect(visual).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        expect(visual?.textureKey).toBe("grok")
        expect(visual?.initialFrame).toBe(RIG_ATLAS_INITIAL_FRAME)

        const files = loadedFiles(visual!)
        expect(files).toEqual([paths.texturePath, paths.atlasPath, paths.atlasPath])
        expect(files).not.toContain(paths.legacyPath)
        expect(paths.texturePath).not.toBe(paths.legacyPath)
        expect(atlas.meta.creature).toBe("grok")
        expect(atlas.meta.legacy).toEqual({ path: paths.legacyPath, layout: "lpc" })
        expect(atlas.frames[RIG_ATLAS_INITIAL_FRAME].sourceSize).toEqual({ w: 64, h: 64 })
    })

    it("shows the rig portrait with the atlas and keeps the legacy portrait for the reversal", () => {
        expect(characterPortraitPath("grok", new Set())).toBe(rigPortraitPath("grok"))
        expect(characterPortraitPath("grok", new Set(["grok"]))).toBe(legacyPortraitPath("grok"))
    })

    it("builds every animation from the atlas once: more Groks add no texture or animation", () => {
        const { scene, anims } = createCreatureScene()
        CharacterRegistry.create("grok", scene, "grok-1")
        const created = anims.createCalls
        expectGrokAtlasAnimations(anims)

        for (let copy = 0; copy < 3; copy++) CharacterRegistry.create("grok", scene, `grok-copy-${copy}`)

        expect(anims.createCalls).toBe(created)
        expectGrokAtlasAnimations(anims)
    })

    it("hits on the impact frames his atlas declares and keeps his feet on the atlas feet row", () => {
        const { scene } = createCreatureScene()
        const grok = CharacterRegistry.create("grok", scene, "grok-impact") as Character
        const impacts = getJsonAtlasImpactFrames(atlas)

        for (const action of ["attacking1", "attacking2"] as const) {
            expect(impacts.get(action), action).toBeGreaterThan(2)
            expect(grok.getAttackAnimationImpactFrame(action)).toBe(impacts.get(action))
        }
        expect(grok.visualFeetRow).toBe(atlas.meta.feet.y)
    })

    it("lands each rig strike on the same tick as the LPC row it replaces, with the same length", () => {
        const impacts = getJsonAtlasImpactFrames(atlas)
        for (const action of ["attacking1", "attacking2"] as const) {
            const row = LPC_SPRITESHEET_ANIMATIONS.find((animation) => animation.key === action)!
            for (const direction of directions) expect(atlas.animations[`${action}_${direction}`], `${action} ${direction}`).toHaveLength(row.usedFramesPerRow)
            expect(impacts.get(action), action).toBe(LPC_SPRITESHEET_DEFAULT_IMPACT_FRAME)
        }
    })

    it("fails loudly when his atlas data is missing instead of playing without animations", () => {
        const { scene } = createCreatureScene({ cache: permissive({ json: permissive({ get: () => undefined }) }) })
        expect(() => CharacterRegistry.create("grok", scene, "grok-missing")).toThrow(/Atlas animation metadata not found for "grok"/)
    })

    it("Berserker tints the atlas sprite while he is low on health and clears it when he is healthy", () => {
        const arena = createCombatArena()
        const grok = arena.addPlayer(CharacterRegistry.create("grok", arena.scene, "grok-berserk") as Barbarian, 0, 0)
        const enemies: Creature[] = [arena.addEnemy(MonsterRegistry.create("zombie", arena.scene), 160, 0), arena.addEnemy(MonsterRegistry.create("slime", arena.scene), 200, 80)]
        grok.target = enemies[0]
        const anims = arena.scene.anims as unknown as FakeAnimationManager
        const created = anims.createCalls
        // The runtime stub has no tint pipeline: record the sprite tint calls the class makes.
        const setTint = vi.fn(() => grok)
        const clearTint = vi.fn(() => grok)
        Object.assign(grok, { setTint, clearTint })

        grok.health = grok.maxHealth
        grok.scaleSpeedWithLife()
        expect(clearTint).toHaveBeenCalled()
        expect(setTint).not.toHaveBeenCalled()

        grok.health = Math.max(1, grok.maxHealth * 0.01)
        grok.scaleSpeedWithLife()
        expect(setTint).toHaveBeenLastCalledWith(0xff0000)
        expect(grok.missingHealthMultiplier).toBeGreaterThan(1)

        expect(CreatureVisualRegistry.get("grok")?.textureKey).toBe("grok")
        expect(grok.visualFeetRow).toBe(atlas.meta.feet.y)
        expect(anims.createCalls).toBe(created)
        expectGrokAtlasAnimations(anims)
    })
})

describe.runIf(migrated)("returning Grok to his legacy visual (GRI-54)", () => {
    const registered = CreatureVisualRegistry.get("grok")!
    afterEach(() => CreatureVisualRegistry.register("grok", registered))

    it("picks his LPC sheet only for him; the other migrated creatures keep their atlas", () => {
        const legacy = new Set(["grok"])
        const grok = migratedCreatureVisual("grok", legacy)
        expect(grok).toBeInstanceOf(SpritesheetCreatureVisualDefinition)
        expect(grok).not.toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        expect(grok.textureKey).toBe("grok")
        expect(loadedFiles(grok)).toEqual([paths.legacyPath])
        for (const name of ["dranho", "iago", "zombie", "skeleton", "rukia", "maximus"]) expect(migratedCreatureVisual(name, legacy)).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
    })

    it("a legacy Grok plays the LPC rows again (no casting row) under the same keys", () => {
        CreatureVisualRegistry.register("grok", migratedCreatureVisual("grok", new Set(["grok"])))
        const { scene, anims } = createCreatureScene()
        CharacterRegistry.create("grok", scene, "grok-legacy")

        for (const animation of LPC_SPRITESHEET_ANIMATIONS) {
            for (const direction of directions) expect(anims.exists(creatureAnimationKey("grok", animation.key, direction))).toBe(true)
        }
        expect(anims.exists(creatureAnimationKey("grok", "casting", "down"))).toBe(false)
    })

    it("draws the attack variant the same way with either visual: same weighted draws, same variants", () => {
        const withAtlas = attackSeries(DRAWS)
        CreatureVisualRegistry.register("grok", migratedCreatureVisual("grok", new Set(["grok"])))
        const withLegacy = attackSeries(DRAWS)

        expect(withAtlas.variants).toEqual(DRAWS.map((draw) => `attacking${draw}`))
        expect(withLegacy.variants).toEqual(withAtlas.variants)
        expect(withAtlas.calls).toEqual(DRAWS.map(() => [1, 2]))
        expect(withLegacy.calls).toEqual(withAtlas.calls)
    })

    it("a saved Grok comes back identical with either visual: saves never store the visual", () => {
        const { scene } = createCreatureScene()
        const withAtlas = CharacterRegistry.create("grok", scene, "grok-save") as Character
        withAtlas.levelUpTo(2)
        const dto = withAtlas.getDto()

        CreatureVisualRegistry.register("grok", migratedCreatureVisual("grok", new Set(["grok"])))
        const { scene: reloaded } = createCreatureScene()
        const withLegacy = CharacterRegistry.create("grok", reloaded, dto.id) as Character
        withLegacy.loadFromDto(dto)

        expect(withLegacy.getDto()).toEqual(dto)
    })
})
