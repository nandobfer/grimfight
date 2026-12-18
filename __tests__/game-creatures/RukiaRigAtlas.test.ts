import { creatureRig, CREATURE_RIG_CATALOG } from "../../src/game/creature/visual/CreatureRigCatalog"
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
import { Rukia } from "../../src/game/creature/classes/Rukia"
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

const paths = creatureRig("rukia")
const atlas = JSON.parse(readFileSync(join(process.cwd(), "public/assets", paths.atlasPath), "utf8")) as JsonAtlasData & {
    meta: { feet: { x: number; y: number }; origin: { x: number; y: number }; creature: string }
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

describe("Rukia plays her rig atlas (GRI-63)", () => {
    it("loads only her character atlas", () => {
        const visual = CreatureVisualRegistry.get("rukia")
        expect(visual).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        expect(visual?.textureKey).toBe("rukia")
        expect(visual?.initialFrame).toBe("idle_down_0")

        const files = loadedFiles(visual!)
        expect(files).toEqual([paths.texturePath, paths.atlasPath, paths.atlasPath])
        expect(atlas.meta.creature).toBe("rukia")
        expect(atlas.frames["idle_down_0"].sourceSize).toEqual({ w: 64, h: 64 })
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
