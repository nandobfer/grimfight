import { afterEach, describe, expect, it, vi } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"

// GRI-63: Rukia, the first character migrated from an LPC sheet, plays her rig atlas
// (`characters/rukia-rig.*`) in combat and during Frozen Blades, next to legacy and migrated
// creatures, and goes back to `characters/rukia.png` with the debug menu choice.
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
import { Rukia } from "../../src/game/creature/classes/Rukia"
import type { Creature } from "../../src/game/creature/Creature"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { rigAtlasMigration, rigAtlasPaths } from "../../src/game/creature/visual/CreatureVisualMigration"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { getJsonAtlasImpactFrames, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { LPC_SPRITESHEET_ANIMATIONS } from "../../src/game/creature/visual/LpcSpritesheetLayout"
import { migratedCreatureVisual, RIG_ATLAS_INITIAL_FRAME } from "../../src/game/creature/visual/migratedCreatureVisual"
import { SpritesheetCreatureVisualDefinition, SvgSpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { createCombatArena } from "../support/combatArena"
import { createCreatureScene } from "../support/creatureWorld"
import { FakeAnimationManager } from "../support/fakeAnimationManager"
import { permissive } from "../support/phaserRuntimeStub"

void Game

const directions = ["up", "left", "down", "right"] as const
const actions = ["idle", "walking", "attacking1", "attacking2", "casting"] as const

// While Rukia is listed in `RIG_ATLAS_MIGRATIONS`; once her entry is removed (reverted for good),
// RukiaMigrationRemoval.test.ts covers her instead.
const migration = rigAtlasMigration("rukia")
const migrated = Boolean(migration)
const paths = rigAtlasPaths(migration ?? { name: "rukia", kind: "character", legacy: "lpc" })
const atlas = JSON.parse(readFileSync(join(process.cwd(), "public/assets", paths.atlasPath), "utf8")) as JsonAtlasData & {
    meta: { feet: { x: number; y: number }; origin: { x: number; y: number }; creature: string; legacy: { path: string; layout: string } }
}

function expectRukiaAtlasAnimations(anims: FakeAnimationManager) {
    for (const action of actions) {
        for (const direction of directions) {
            const animation = anims.get(creatureAnimationKey("rukia", action, direction))
            expect(animation, `${action} ${direction}`).toBeDefined()
            expect(new Set(animation.frames.map((frame) => frame.textureKey))).toEqual(new Set(["rukia"]))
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

afterEach(() => vi.restoreAllMocks())

describe.runIf(migrated)("Rukia plays her rig atlas (GRI-63)", () => {
    it("loads the character atlas written next to her LPC sheet, never the sheet itself", () => {
        const visual = CreatureVisualRegistry.get("rukia")
        expect(visual).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        expect(visual?.textureKey).toBe("rukia")
        expect(visual?.initialFrame).toBe(RIG_ATLAS_INITIAL_FRAME)

        const files = loadedFiles(visual!)
        expect(files).toEqual([paths.texturePath, paths.atlasPath, paths.atlasPath])
        expect(files).not.toContain(paths.legacyPath)
        expect(atlas.meta.creature).toBe("rukia")
        expect(atlas.meta.legacy).toEqual({ path: paths.legacyPath, layout: "lpc" })
        expect(atlas.frames[RIG_ATLAS_INITIAL_FRAME].sourceSize).toEqual({ w: 64, h: 64 })
    })

    it("builds every animation from the atlas once: more Rukias add no texture or animation", () => {
        const { scene, anims } = createCreatureScene()
        CharacterRegistry.create("rukia", scene, "rukia-1")
        const created = anims.createCalls
        expectRukiaAtlasAnimations(anims)

        for (let copy = 0; copy < 3; copy++) CharacterRegistry.create("rukia", scene, `rukia-copy-${copy}`)

        expect(anims.createCalls).toBe(created)
        expectRukiaAtlasAnimations(anims)
    })

    it("hits on the impact frames her atlas declares and keeps her feet on the atlas feet row", () => {
        const { scene } = createCreatureScene()
        const rukia = CharacterRegistry.create("rukia", scene, "rukia-impact") as Character
        const impacts = getJsonAtlasImpactFrames(atlas)

        for (const action of ["attacking1", "attacking2"] as const) {
            expect(impacts.get(action), action).toBeGreaterThan(1)
            expect(rukia.getAttackAnimationImpactFrame(action)).toBe(impacts.get(action))
        }
        expect(rukia.visualFeetRow).toBe(atlas.meta.feet.y)
    })

    it("fails loudly when her atlas data is missing instead of playing without animations", () => {
        const { scene } = createCreatureScene({ cache: permissive({ json: permissive({ get: () => undefined }) }) })
        expect(() => CharacterRegistry.create("rukia", scene, "rukia-missing")).toThrow(/Atlas animation metadata not found for "rukia"/)
    })

    it("Frozen Blades dashes and strikes with the atlas visual: same texture, feet row and animations", () => {
        const arena = createCombatArena()
        const rukia = arena.addPlayer(CharacterRegistry.create("rukia", arena.scene, "rukia-blades") as Rukia, 0, 0)
        // A migrated monster and a legacy one on the other side.
        const enemies: Creature[] = [arena.addEnemy(MonsterRegistry.create("zombie", arena.scene), 160, 0), arena.addEnemy(MonsterRegistry.create("slime", arena.scene), 200, 80)]
        rukia.target = enemies[0]
        const anims = arena.scene.anims as unknown as FakeAnimationManager
        const created = anims.createCalls
        const lastPlay = arena.lastPlay(rukia)

        const dashes: Array<{ x: number; y: number; onComplete: () => void }> = []
        let chain: { onStart?: () => void; onComplete?: () => void } = {}
        Object.assign(arena.scene.tweens, {
            chain: (config: typeof chain) => {
                chain = config
                return permissive({ add: (list: typeof dashes) => void dashes.push(...list), play: () => config.onStart?.(), stop: () => undefined })
            },
        })
        const health = enemies.map((enemy) => enemy.health)

        rukia.castAbility()
        expect(rukia.casting).toBe(true)
        expect(dashes).toHaveLength(Rukia.abilityAttacksCount)

        const moves: Array<[number, number]> = []
        rukia.on("move", (_creature: Creature, x: number, y: number) => moves.push([x, y]))
        for (const dash of dashes) {
            rukia.setPosition(dash.x, dash.y)
            dash.onComplete()
        }
        chain.onComplete?.()

        expect(moves).toEqual(dashes.map((dash) => [dash.x, dash.y]))
        expect(enemies.some((enemy, index) => enemy.health < health[index])).toBe(true)
        expect(rukia.casting).toBe(false)
        expect(CreatureVisualRegistry.get("rukia")?.textureKey).toBe("rukia")
        expect(rukia.visualFeetRow).toBe(atlas.meta.feet.y)
        expect(anims.createCalls).toBe(created)
        expect(arena.lastPlay(rukia)).toBe(lastPlay)
        expectRukiaAtlasAnimations(anims)
    })
})

describe.runIf(migrated)("returning Rukia to her legacy visual (GRI-63)", () => {
    const registered = CreatureVisualRegistry.get("rukia")!
    afterEach(() => CreatureVisualRegistry.register("rukia", registered))

    it("picks her LPC sheet only for her; the other migrated creatures keep their atlas", () => {
        const legacy = new Set(["rukia"])
        const rukia = migratedCreatureVisual("rukia", legacy)
        expect(rukia).toBeInstanceOf(SpritesheetCreatureVisualDefinition)
        expect(rukia).not.toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        expect(rukia.textureKey).toBe("rukia")
        expect(loadedFiles(rukia)).toEqual([paths.legacyPath])
        for (const name of ["dranho", "iago", "zombie", "skeleton"]) expect(migratedCreatureVisual(name, legacy)).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
    })

    it("a legacy Rukia plays the LPC rows again (no casting row) under the same keys", () => {
        CreatureVisualRegistry.register("rukia", migratedCreatureVisual("rukia", new Set(["rukia"])))
        const { scene, anims } = createCreatureScene()
        CharacterRegistry.create("rukia", scene, "rukia-legacy")

        for (const animation of LPC_SPRITESHEET_ANIMATIONS) {
            for (const direction of directions) expect(anims.exists(creatureAnimationKey("rukia", animation.key, direction))).toBe(true)
        }
        expect(anims.exists(creatureAnimationKey("rukia", "casting", "down"))).toBe(false)
    })

    it("a saved Rukia comes back identical with either visual: saves never store the visual", () => {
        const { scene } = createCreatureScene()
        const withAtlas = CharacterRegistry.create("rukia", scene, "rukia-save") as Character
        withAtlas.levelUpTo(2)
        const dto = withAtlas.getDto()

        CreatureVisualRegistry.register("rukia", migratedCreatureVisual("rukia", new Set(["rukia"])))
        const { scene: reloaded } = createCreatureScene()
        const withLegacy = CharacterRegistry.create("rukia", reloaded, dto.id) as Character
        withLegacy.loadFromDto(dto)

        expect(withLegacy.getDto()).toEqual(dto)
    })
})
