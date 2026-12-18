import { standardImpacts, shortIdleClips, impactFraction } from "../support/rigClips"
import { RIG_TIMING } from "../../scripts/creature-rig/reference"
import { creatureRig, characterPortraitPath, CREATURE_RIG_CATALOG } from "../../src/game/creature/visual/CreatureRigCatalog"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import sharp from "sharp"
import { OPAQUE_ALPHA } from "../../scripts/creature-rig/airborne"
import { opaqueCorners, portraitPoseName } from "../../scripts/creature-rig/portrait"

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
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { Antonio } from "../../src/game/creature/classes/Antonio"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { getJsonAtlasImpactFrames, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { ANTONIO_POSES, ANTONIO_SKIN } from "../../assets-src/creatures/antonio/antonio.skin"
import { createCombatArena } from "../support/combatArena"
import { createCreatureScene } from "../support/creatureWorld"

void Game

const directions = ["up", "left", "down", "right"] as const
const attacks = ["attacking1", "attacking2"] as const
const loops = ["idle", "walking", "casting"] as const
const views = ["front", "back", "side"] as const
const registered = CreatureVisualRegistry.get("antonio")!
const fixture = creatureRig("antonio")
function publicFile(path: string): string {
    return join(process.cwd(), "public/assets", path)
}

function antonioAtlas(): JsonAtlasData {
    return JSON.parse(readFileSync(publicFile(fixture.atlasPath), "utf8")) as JsonAtlasData
}

function buildAntonio(scene: Game, id = `antonio-${Math.random()}`): Antonio {
    return CharacterRegistry.create("antonio", scene, id) as Antonio
}

function referenceClip(key: (typeof shortIdleClips)[number]["key"]) {
    return shortIdleClips.find((animation) => animation.key === key)!
}

/** Ticks of a clip, holds expanded, as the game plays them. */
function clipTicks(action: string): string[] {
    const clip = ANTONIO_SKIN.clips.find((entry) => entry.action === action)!
    return clip.frames.flatMap((frame) => Array.from({ length: frame.hold ?? 1 }, () => frame.pose))
}

afterEach(() => {
    CreatureVisualRegistry.register("antonio", registered)
    vi.restoreAllMocks()
})

it("registers the sprite and portrait selected by the installed catalog", () => {
    expect(registered.textureKey).toBe("antonio")
    expect(characterPortraitPath("antonio")).toBe("portraits/antonio-rig.webp")
})

// The scene's preload and the real visual/portrait resolvers share this isolated Vitest module.

describe("Antonio on the rig atlas (GRI-81)", () => {
    it("names his creature and the SVG it replaced, with 64x64 source frames for every action and direction", () => {
        const atlas = antonioAtlas()
        const meta = atlas.meta as { creature?: string }
        expect(meta.creature).toBe("antonio")
        for (const action of [...loops, ...attacks]) {
            for (const direction of directions) {
                const frames = atlas.animations?.[`${action}_${direction}`]
                expect(frames?.length, `${action}_${direction}`).toBeGreaterThan(0)
                for (const name of frames!) expect(atlas.frames[name]?.sourceSize, name).toEqual({ w: 64, h: 64 })
            }
        }
    })

    it("keeps the SVG timing: each attack has its frame count and impact frame, each loop its length within one tick", () => {
        const atlas = antonioAtlas()
        const impacts = getJsonAtlasImpactFrames(atlas)
        for (const action of attacks) {
            for (const direction of directions) {
                const frames = atlas.animations![`${action}_${direction}`]
                expect(frames, `${action}_${direction}`).toHaveLength(referenceClip(action).frameCount)
            }
            expect(impacts.get(action), action).toBe(standardImpacts[action])
            expect(impactFraction(impacts.get(action)!, referenceClip(action).frameCount)).toBeCloseTo(RIG_TIMING.standard.impactFractions[action])
        }
        for (const action of loops) {
            for (const direction of directions) {
                const key = `${action}_${direction}` as const
                const frames = atlas.animations![key]!
                const rate = atlas.clips![key]?.frameRate ?? 0
                expect(frames, key).toHaveLength(referenceClip(action).frameCount)
                expect(frames.length / rate, key).toBeCloseTo(RIG_TIMING.standard.cycles[action])
            }
        }
        for (const direction of directions) expect(atlas.animations![`casting_${direction}`], direction).toHaveLength(referenceClip("casting").frameCount)
    })

    it("plays every action from the atlas, with the impact frames the atlas declares", () => {
        const { scene, anims } = createCreatureScene()
        const antonio = buildAntonio(scene)
        const atlas = antonioAtlas()
        const impacts = getJsonAtlasImpactFrames(atlas)
        for (const action of [...loops, ...attacks]) {
            for (const direction of directions) {
                const frames = anims.get(creatureAnimationKey("antonio", action, direction)).frames
                expect(frames.map((frame) => frame.textureFrame), `${action}_${direction}`).toEqual(atlas.animations![`${action}_${direction}`])
            }
        }
        for (const action of attacks) expect(antonio.getAttackAnimationImpactFrame(action)).toBe(impacts.get(action))
    })

    it("repeated units add no animation or texture", () => {
        const { scene, anims } = createCreatureScene()
        buildAntonio(scene, "antonio-1")
        const created = anims.createCalls
        for (let copy = 0; copy < 4; copy++) buildAntonio(scene, `antonio-copy-${copy}`)
        expect(anims.createCalls).toBe(created)
        expect(CreatureVisualRegistry.get("antonio")?.textureKey).toBe("antonio")
    })

    it("keeps the entire silhouette above ground with clearance for every claw and bite", async () => {
        const atlas = antonioAtlas()
        const { data, info } = await sharp(publicFile(fixture.texturePath)).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
        expect(atlas.meta?.origin).toEqual({ x: 0.5, y: 0.75 })
        expect(atlas.meta?.feet).toEqual({ x: 32, y: 56 })
        for (const [name, { frame, spriteSourceSize }] of Object.entries(atlas.frames)) {
            const bounds = [64, 64, 0, 0]
            for (let y = 0; y < frame.h; y++) for (let x = 0; x < frame.w; x++) {
                if (data[((frame.y + y) * info.width + frame.x + x) * 4 + 3] < OPAQUE_ALPHA) continue
                const left = spriteSourceSize!.x + x
                const top = spriteSourceSize!.y + y
                bounds[0] = Math.min(bounds[0], left)
                bounds[1] = Math.min(bounds[1], top)
                bounds[2] = Math.max(bounds[2], left)
                bounds[3] = Math.max(bounds[3], top)
            }
            const [left, top, right, bottom] = bounds
            expect(left < right && top < bottom && left > 0 && top > 0 && right < 63 && bottom <= atlas.meta!.feet!.y, `${name}: ${bounds}`).toBe(true)
        }
    })

    it("keeps the claws and carapace through all poses and peaks the right effect at each impact", () => {
        for (const view of views) {
            const slots = ANTONIO_SKIN.drawOrder[view].map(id => ANTONIO_SKIN.parts.find(part => part.id === id)!)
            const kit = ["head", "torso", "pelvis", "handL", "handR", "footL", "footR"]
            if (view !== "back") kit.push("jawL", "jawR")
            for (const clip of ANTONIO_SKIN.clips) for (const key of clipTicks(clip.action)) {
                const pose = ANTONIO_POSES[key]
                const visible = slots.filter(part => !part.effect || pose.effects?.[part.effect])
                expect(visible.filter(part => part.layer === "body").map(part => part.bone)).toEqual(expect.arrayContaining(kit))
            }
            expect(slots.filter(part => part.layer === "fx").map(part => part.effect)).toEqual(expect.arrayContaining(["venom", "sparks", "slash"]))
        }
        for (const action of attacks) {
            const keys = clipTicks(action)
            const impact = standardImpacts[action] - 1
            const effect = action === "attacking1" ? "slash" : "sparks"
            expect(keys.slice(1, impact).length).toBeGreaterThanOrEqual(2)
            for (const key of keys.slice(1, impact)) {
                expect(ANTONIO_POSES[key]).not.toEqual(ANTONIO_POSES[keys[0]])
                expect(ANTONIO_POSES[key].effects?.[effect]).toBeUndefined()
            }
            expect(ANTONIO_POSES[keys[impact]].effects?.[effect]).toBe(1)
        }
    })

    it("uses the first idle pose and the rig portrait", async () => {
        expect(portraitPoseName(ANTONIO_SKIN, ANTONIO_POSES)).toBe(clipTicks("idle")[0])
        const path = characterPortraitPath("antonio")
        expect(path).toBe("portraits/antonio-rig.webp")
        const { data, info } = await sharp(publicFile(path)).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
        expect([info.width, info.height]).toEqual([64, 64])
        expect(opaqueCorners(data, info.width)).toEqual([])
        expect(data.includes(Buffer.from([6, 10, 8, 255]))).toBe(true)
    })

    it("plays the directional bite and hatches eggs immediately", () => {
        const arena = createCombatArena()
        const unit = arena.addPlayer(buildAntonio(arena.scene))
        const target = arena.addEnemy(MonsterRegistry.create("zombie", arena.scene))
        unit.target = target
        const play = vi.spyOn(unit, "play")
        const heal = vi.spyOn(unit, "heal")
        for (const facing of directions) {
            unit.facing = facing
            unit.castAbility()
            expect(play).toHaveBeenCalledWith({ key: `antonio-casting-${facing}`, frameRate: 14, repeat: 0 }, true)
            expect(heal).toHaveBeenCalled()
            expect(unit.casting).toBe(false)
            heal.mockClear()
        }
    })

    it("preserves weighted strike choices and interleaved loot rolls across runs", () => {
        const sequence = () => {
            const unit = buildAntonio(createCreatureScene().scene)
            let seed = 81
            const next = () => seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
            const pick = vi.spyOn(Phaser.Math.RND, "weightedPick").mockImplementation(items => items[next() >>> 31])
            const result = Array.from({ length: 10 }, () => [unit.getAttackingAnimation(), next()])
            expect(pick.mock.calls).toEqual(result.map(() => [[1, 2]]))
            expect(result.map(([variant]) => variant)).toEqual(pick.mock.results.map(({ value }) => `attacking${value}`))
            pick.mockRestore()
            return result
        }
        expect(sequence()).toEqual(sequence())
    })
})
