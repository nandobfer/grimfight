import { afterEach, describe, expect, it, vi } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"

// GRI-61: Reno, the first character migrated from an LPC sheet, built for real on the Phaser runtime
// stub. With the atlas he alternates the standard attacks like the other creatures; with the legacy
// visual he plays the single punch his class always played, from the same contract module.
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
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { characterPortraitPath, legacyPortraitPath, rigAtlasMigration, rigAtlasPaths, rigPortraitPath } from "../../src/game/creature/visual/CreatureVisualMigration"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { getJsonAtlasImpactFrames, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { RENO_LEGACY_ATTACK } from "../../src/game/creature/visual/LegacyClassAttacks"
import { LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW } from "../../src/game/creature/visual/LpcSpritesheetLayout"
import { migratedCreatureVisual } from "../../src/game/creature/visual/migratedCreatureVisual"
import { SpritesheetCreatureVisualDefinition, SvgSpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { createCreatureScene } from "../support/creatureWorld"

void Game

const directions = ["up", "left", "down", "right"] as const
const registered = CreatureVisualRegistry.get("reno")!

function renoAtlas(): JsonAtlasData {
    return JSON.parse(readFileSync(join(process.cwd(), "public/assets", rigAtlasPaths(rigAtlasMigration("reno")!).atlasPath), "utf8")) as JsonAtlasData
}

function attacksPicked(reno: Character, draws = 200): Set<string> {
    const picked = new Set<string>()
    for (let draw = 0; draw < draws; draw++) picked.add(reno.getAttackingAnimation())
    return picked
}

afterEach(() => {
    CreatureVisualRegistry.register("reno", registered)
    vi.restoreAllMocks()
})

describe("Reno on the rig atlas (GRI-61)", () => {
    it("is registered with the atlas written next to his legacy LPC sheet, which stays for the reversal", () => {
        expect(registered).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        const paths = rigAtlasPaths(rigAtlasMigration("reno")!)
        expect(paths.texturePath).toBe("spritesheets/characters/reno-rig.png")
        expect(paths.legacyPath).toBe("spritesheets/characters/reno.png")
    })

    it("alternates the standard attacks of his atlas, both landing on the impact frame the atlas declares", () => {
        const { scene, anims } = createCreatureScene()
        const reno = CharacterRegistry.create("reno", scene, "reno-atlas") as Character
        const impacts = getJsonAtlasImpactFrames(renoAtlas())

        // The base creature draws between the two standard attacks: each draw reaches its own attack.
        const draw = vi.spyOn(phaser.runtime.Math.RND, "weightedPick")
        for (const [index, action] of ["attacking1", "attacking2"].entries()) {
            draw.mockImplementation(<T>(array: T[]) => array[index])
            expect(reno.getAttackingAnimation()).toBe(action)
        }
        draw.mockRestore()
        for (const picked of attacksPicked(reno)) expect(["attacking1", "attacking2"]).toContain(picked)
        for (const action of ["attacking1", "attacking2"] as const) {
            expect(reno.getAttackAnimationImpactFrame(action)).toBe(impacts.get(action))
            for (const direction of directions) expect(anims.exists(creatureAnimationKey("reno", action, direction))).toBe(true)
        }
        // The legacy single attack is never created with the atlas.
        expect(anims.exists(creatureAnimationKey("reno", RENO_LEGACY_ATTACK.action, "down"))).toBe(false)
    })

    it("repeated units add no animation or texture", () => {
        const { scene, anims } = createCreatureScene()
        CharacterRegistry.create("reno", scene, "reno-1")
        const created = anims.createCalls
        for (let copy = 0; copy < 4; copy++) CharacterRegistry.create("reno", scene, `reno-copy-${copy}`)
        expect(anims.createCalls).toBe(created)
        expect(CreatureVisualRegistry.get("reno")?.textureKey).toBe("reno")
    })

    it("his attack (and so the Frozen Fingers shard) lands once, on the impact frame of the attack he picked", () => {
        const { scene } = createCreatureScene()
        const reno = CharacterRegistry.create("reno", scene, "reno-shot") as Character
        const landed = vi.spyOn(reno, "landAttack").mockImplementation(() => undefined)
        const listened = vi.spyOn(reno, "onAnimationFrame")
        const draw = vi.spyOn(phaser.runtime.Math.RND, "weightedPick")
        Object.assign(reno, { anims: { get: () => null }, play: () => reno, target: { active: true }, facing: "down", updateFacingDirection: () => undefined })

        // The game's own attack path picks the variant (no stub on getAttackingAnimation): each draw plays its attack.
        for (const [drawIndex, action] of (["attacking1", "attacking2"] as const).entries()) {
            draw.mockImplementation(<T>(array: T[]) => array[drawIndex])
            landed.mockClear()
            listened.mockClear()
            reno.attacking = false
            reno.startAttack()

            const key = creatureAnimationKey("reno", action, "down")
            expect(listened).toHaveBeenCalledTimes(1)
            expect(listened.mock.calls[0][0]).toBe(key)
            expect(listened.mock.calls[0][1]).toBe(reno.getAttackAnimationImpactFrame(action))
            const impact = reno.getAttackAnimationImpactFrame(action)
            const frameCount = scene.anims.get(key).frames.length
            expect(impact).toBeGreaterThan(1)
            for (let index = 1; index <= frameCount; index++) {
                reno.emit("animationupdate", { key }, { index })
                expect(landed.mock.calls.length, `${action} frame ${index}`).toBe(index < impact ? 0 : 1)
            }
            reno.emit("animationcomplete")
            expect(reno.attacking).toBe(false)
        }
    })
})

describe("Reno back on his legacy visual (GRI-61)", () => {
    it("plays the single punch of his class again: the thrust row and impact of the contract, under the same keys", () => {
        const legacy = migratedCreatureVisual("reno", new Set(["reno"]))
        expect(legacy).toBeInstanceOf(SpritesheetCreatureVisualDefinition)
        expect(legacy).not.toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        CreatureVisualRegistry.register("reno", legacy)

        const { scene, anims } = createCreatureScene()
        const reno = CharacterRegistry.create("reno", scene, "reno-legacy") as Character

        expect(attacksPicked(reno)).toEqual(new Set([RENO_LEGACY_ATTACK.action]))
        expect(reno.getAttackAnimationImpactFrame(RENO_LEGACY_ATTACK.action)).toBe(RENO_LEGACY_ATTACK.impactFrame)
        for (const [column, direction] of directions.entries()) {
            const animation = anims.get(creatureAnimationKey("reno", RENO_LEGACY_ATTACK.action, direction))
            const start = RENO_LEGACY_ATTACK.startingFrame + column * LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW
            expect(animation.frames.map((frame) => Number(frame.textureFrame))).toEqual(Array.from({ length: RENO_LEGACY_ATTACK.usedFramesPerRow }, (_, index) => start + index))
            expect(anims.exists(creatureAnimationKey("reno", "attacking1", direction))).toBe(false)
            expect(anims.exists(creatureAnimationKey("reno", "casting", direction))).toBe(false)
        }
    })

    it("shows the legacy portrait with the legacy visual and the rig portrait with the atlas", () => {
        expect(characterPortraitPath("reno", new Set())).toBe(rigPortraitPath("reno"))
        expect(characterPortraitPath("reno", new Set(["reno"]))).toBe(legacyPortraitPath("reno"))
    })

    it("a saved Reno comes back identical with either visual: saves never store the visual", () => {
        const { scene } = createCreatureScene()
        const withAtlas = CharacterRegistry.create("reno", scene, "reno-save") as Character
        withAtlas.levelUpTo(2)
        const dto = withAtlas.getDto()

        CreatureVisualRegistry.register("reno", migratedCreatureVisual("reno", new Set(["reno"])))
        const { scene: reloaded } = createCreatureScene()
        const withLegacy = CharacterRegistry.create("reno", reloaded, dto.id) as Character
        withLegacy.loadFromDto(dto)

        expect(withLegacy.getDto()).toEqual(dto)
    })
})
