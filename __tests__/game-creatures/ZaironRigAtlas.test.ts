import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"

const phaser = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    ;(globalThis as Record<string, unknown>).Phaser = runtime
    return { runtime }
})

vi.mock("phaser", () => new Proxy({ __esModule: true }, {
    get: (target, key) => (key === "default" ? phaser.runtime : key in target ? Reflect.get(target, key) : phaser.runtime[key]),
    has: () => true,
}))

import { decodePortrait, opaqueCorners, PORTRAIT_SIZE } from "../../scripts/creature-rig/portrait"
import { Game } from "../../src/game/scenes/Game"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { Necromancer } from "../../src/game/creature/classes/Necromancer"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { getJsonAtlasImpactFrames, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { LPC_SPRITESHEET_DEFAULT_IMPACT_FRAME, lpcSpritesheetAnimation } from "../../src/game/creature/visual/LpcSpritesheetLayout"
import { migratedCreatureVisual } from "../../src/game/creature/visual/migratedCreatureVisual"
import { createCreatureScene } from "../support/creatureWorld"

void Game

const assets = join(process.cwd(), "public/assets")
const original = CreatureVisualRegistry.get("zairon")!
const attacks = ["attacking1", "attacking2"] as const

afterEach(() => {
    CreatureVisualRegistry.register("zairon", original)
    vi.restoreAllMocks()
})

describe("Zairon's rig atlas and LPC reversal", () => {
    it("preloads a distinct atlas, uses its frames and impact metadata, and shares it across copies", () => {
        const atlas = vi.fn()
        const json = vi.fn()
        const { scene, anims } = createCreatureScene({ load: { atlas, json } })
        CreatureVisualRegistry.preload(["zairon"], scene)
        expect(atlas).toHaveBeenCalledOnce()
        expect(json).toHaveBeenCalledOnce()
        const [key, textureUrl, atlasUrl] = atlas.mock.calls[0]
        expect(key).toBe("zairon")
        expect(textureUrl.split("?")[0]).toBe("spritesheets/characters/zairon-rig.png")
        expect(atlasUrl.split("?")[0]).toBe("spritesheets/characters/zairon-rig.json")
        expect(json).toHaveBeenCalledWith("zairon-atlas-data", atlasUrl)
        expect(existsSync(join(assets, textureUrl.split("?")[0]))).toBe(true)
        expect(existsSync(join(assets, "spritesheets/characters/zairon.png"))).toBe(true)

        const data = JSON.parse(readFileSync(join(assets, atlasUrl.split("?")[0]), "utf8")) as JsonAtlasData
        const impacts = getJsonAtlasImpactFrames(data)
        const character = CharacterRegistry.create("zairon", scene, "first")
        expect(character).toBeInstanceOf(Necromancer)
        const pick = vi.spyOn(Phaser.Math.RND, "weightedPick")
        for (const [index, action] of attacks.entries()) {
            pick.mockReturnValueOnce(index + 1)
            expect(character.getAttackingAnimation()).toBe(action)
            const animation = anims.get(creatureAnimationKey("zairon", action, "down"))
            expect(animation.frames.map((frame) => frame.textureFrame)).toEqual(data.animations[`${action}_down`])
            expect(character.getAttackAnimationImpactFrame(action)).toBe(impacts.get(action))
        }
        const created = anims.createCalls
        CharacterRegistry.create("zairon", scene, "second")
        expect(anims.createCalls).toBe(created)
        expect(atlas).toHaveBeenCalledOnce()
        expect(json).toHaveBeenCalledOnce()
    })

    it.each([undefined, { frames: {} }])("reports missing or malformed animation metadata (%j)", (data) => {
        const { scene } = createCreatureScene({ cache: { json: { get: () => data } } })
        expect(() => CharacterRegistry.create("zairon", scene, "broken")).toThrow('Atlas animation metadata not found for "zairon"')
    })

    it("uses the standard LPC attack rows and has no casting row after reversal", () => {
        CreatureVisualRegistry.register("zairon", migratedCreatureVisual("zairon", new Set(["zairon"])))
        const { scene, anims } = createCreatureScene()
        const character = CharacterRegistry.create("zairon", scene, "legacy")
        const pick = vi.spyOn(Phaser.Math.RND, "weightedPick")
        for (const [index, action] of attacks.entries()) {
            pick.mockReturnValueOnce(index + 1)
            expect(character.getAttackingAnimation()).toBe(action)
            const row = lpcSpritesheetAnimation(action)
            const frames = anims.get(creatureAnimationKey("zairon", action, "up")).frames
            expect(frames.map((frame) => Number(frame.textureFrame))).toEqual(Array.from({ length: row.usedFramesPerRow }, (_, offset) => row.startingFrame + offset))
            expect(character.getAttackAnimationImpactFrame(action)).toBe(LPC_SPRITESHEET_DEFAULT_IMPACT_FRAME)
        }
        expect(anims.exists(creatureAnimationKey("zairon", "casting", "down"))).toBe(false)
    })

    it("exports a transparent rig portrait with four clear corners", async () => {
        const portrait = await decodePortrait(join(assets, "portraits/zairon-rig.webp"))
        expect([portrait.width, portrait.height]).toEqual([PORTRAIT_SIZE, PORTRAIT_SIZE])
        expect(opaqueCorners(portrait.data, PORTRAIT_SIZE)).toEqual([])
        expect(portrait.data.some((alpha, index) => index % 4 === 3 && alpha === 255)).toBe(true)
    })
})
