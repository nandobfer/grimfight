import { standardClips } from "../support/rigClips"
import { creatureRig, characterPortraitPath, CREATURE_RIG_CATALOG } from "../../src/game/creature/visual/CreatureRigCatalog"
import { afterEach, describe, expect, it, vi } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"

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
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { getJsonAtlasImpactFrames, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { createCombatArena } from "../support/combatArena"
import { createCreatureScene } from "../support/creatureWorld"
import { FakeAnimationManager } from "../support/fakeAnimationManager"
import { permissive } from "../support/phaserRuntimeStub"

void Game

const directions = ["up", "left", "down", "right"] as const
const actions = ["idle", "walking", "attacking1", "attacking2", "casting"] as const

const paths = creatureRig("grok")
const atlas = JSON.parse(readFileSync(join(process.cwd(), "public/assets", paths.atlasPath), "utf8")) as JsonAtlasData & {
    meta: { feet: { x: number; y: number }; origin: { x: number; y: number }; creature: string }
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

describe("Grok plays his rig atlas (GRI-54)", () => {
    it("loads only his character atlas", () => {
        const visual = CreatureVisualRegistry.get("grok")
        expect(visual).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        expect(visual?.textureKey).toBe("grok")
        expect(visual?.initialFrame).toBe("idle_down_0")

        const files = loadedFiles(visual!)
        expect(files).toEqual([paths.texturePath, paths.atlasPath, paths.atlasPath])
        expect(atlas.meta.creature).toBe("grok")
        expect(atlas.frames["idle_down_0"].sourceSize).toEqual({ w: 64, h: 64 })
    })

    it("shows the rig portrait with the atlas", () => {
        expect(characterPortraitPath("grok")).toBe(`portraits/${"grok"}-rig.webp`)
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

    it("lands each rig strike on its contracted tick with the expected duration", () => {
        const impacts = getJsonAtlasImpactFrames(atlas)
        for (const action of ["attacking1", "attacking2"] as const) {
            const row = standardClips.find((animation) => animation.key === action)!
            for (const direction of directions) expect(atlas.animations[`${action}_${direction}`], `${action} ${direction}`).toHaveLength(row.frameCount)
            expect(impacts.get(action), action).toBe(5)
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
