import { afterEach, describe, expect, it, vi } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"

// GRI-68: Freud plays his rig atlas in combat, and the debug choice brings back his LPC sheet with
// the two rows of his 128x128 attack sheet. Real creatures on the Phaser runtime stub.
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
 * Freud on his atlas through an explicit migration list, whatever the real list says: removing his
 * entry to revert him for good leaves this configuration tested. Every lookup goes through it.
 */
vi.mock("../../src/game/creature/visual/CreatureVisualMigration", async (importOriginal) => {
    const actual = await importOriginal<typeof import("../../src/game/creature/visual/CreatureVisualMigration")>()
    const freud = { name: "freud", kind: "character", legacy: "lpc" } as const
    const list = [...actual.RIG_ATLAS_MIGRATIONS.filter((migration) => migration.name !== "freud"), freud]
    const rigAtlasMigration = (name: string) => list.find((migration) => migration.name === name)
    return {
        ...actual,
        RIG_ATLAS_MIGRATIONS: list,
        rigAtlasMigration,
        loadLegacyCreatureVisuals: () => new Set<string>(),
        pageLegacyCreatureVisuals: () => new Set<string>(),
        creatureVisualChoice: (name: string, legacy: ReadonlySet<string> = new Set()) => {
            if (!rigAtlasMigration(name)) throw new Error(`"${name}" is not a creature migrated to a rig atlas`)
            return legacy.has(name) ? "legacy" : "atlas"
        },
    }
})

import { Game } from "../../src/game/scenes/Game"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import type { Creature } from "../../src/game/creature/Creature"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { rigAtlasMigration, rigAtlasPaths } from "../../src/game/creature/visual/CreatureVisualMigration"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { getJsonAtlasImpactFrames, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { FREUD_ATTACK_SHEET, LEGACY_ATTACK_ACTIONS, legacyAttackImpactFraction } from "../../src/game/creature/visual/LegacyAttackSheets"
import { migratedCreatureVisual, RIG_ATLAS_INITIAL_FRAME } from "../../src/game/creature/visual/migratedCreatureVisual"
import { SpritesheetCreatureVisualDefinition, SvgSpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { SoulKnife } from "../../src/game/objects/Projectile/SoulKnife"
import { CREATURE_RIGS } from "../../scripts/creature-rig/creatures"
import { clipImpactFraction, expandClip } from "../../scripts/creature-rig/clips"
import { createCreatureScene } from "../support/creatureWorld"
import type { FakeAnimationManager } from "../support/fakeAnimationManager"

void Game

const name = "freud"
const directions = ["up", "left", "down", "right"] as const
const actions = ["idle", "walking", "attacking1", "attacking2", "casting"] as const
const entry = CREATURE_RIGS.find((rig) => rig.name === name)!

function atlas(): JsonAtlasData {
    return JSON.parse(readFileSync(join(process.cwd(), "public/assets", rigAtlasPaths(rigAtlasMigration(name)!).atlasPath), "utf8")) as JsonAtlasData
}

function definitions(manager: FakeAnimationManager) {
    return [...manager.animations.entries()].filter(([key]) => String(key).startsWith(`${name}-`)).map(([key, animation]) => `${String(key)} ${JSON.stringify(animation)}`)
}

/** Lets a test see what each sprite asks `play` for (the stub sprite has no local animations). */
function observePlays(creature: Creature) {
    const plays: Phaser.Types.Animations.PlayAnimationConfig[] = []
    Object.assign(creature, {
        anims: { get: () => null },
        play: (config: Phaser.Types.Animations.PlayAnimationConfig) => {
            plays.push(config)
            return creature
        },
    })
    return plays
}

const registered = CreatureVisualRegistry.get(name)!
afterEach(() => {
    vi.restoreAllMocks()
    CreatureVisualRegistry.register(name, registered)
})

describe("Freud plays his rig atlas (GRI-68)", () => {
    it("is registered with the character LPC atlas, `<name>-rig`, never downloading the legacy sheets", () => {
        const visual = CreatureVisualRegistry.get(name)
        expect(visual).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        expect(visual?.textureKey).toBe(name)
        expect(visual?.initialFrame).toBe(RIG_ATLAS_INITIAL_FRAME)

        const load = { atlas: vi.fn(), json: vi.fn(), spritesheet: vi.fn() }
        visual!.preload({ load } as unknown as Phaser.Scene)
        const paths = rigAtlasPaths(rigAtlasMigration(name)!)
        expect(load.atlas).toHaveBeenCalledTimes(1)
        expect(load.atlas.mock.calls[0].slice(1).map((path: string) => path.split("?")[0])).toEqual([paths.texturePath, paths.atlasPath])
        expect(load.spritesheet).not.toHaveBeenCalled()
        expect(paths.legacyPath).toBe("spritesheets/characters/freud.png")
    })

    it("every action and direction comes from his atlas, and each attack keeps the frame count and impact of its legacy row", () => {
        const { scene, anims } = createCreatureScene()
        const freud = CharacterRegistry.create(name, scene, "freud-1")
        const impacts = getJsonAtlasImpactFrames(atlas())
        for (const action of actions) {
            for (const direction of directions) {
                const animation = anims.get(creatureAnimationKey(name, action, direction))
                expect(animation, `${action} ${direction}`).toBeDefined()
                expect(new Set(animation.frames.map((frame) => frame.textureKey))).toEqual(new Set([name]))
            }
        }
        for (const action of LEGACY_ATTACK_ACTIONS) {
            const row = FREUD_ATTACK_SHEET.rows![action]
            for (const direction of directions) expect(anims.get(creatureAnimationKey(name, action, direction)).frames).toHaveLength(row.usedFramesPerRow)
            expect(impacts.get(action)).toBe(row.impactFrame)
            expect(freud.getAttackAnimationImpactFrame(action)).toBe(row.impactFrame)
            expect(clipImpactFraction(expandClip(entry.skin.clips.find((clip) => clip.action === action)!))).toBeCloseTo(legacyAttackImpactFraction(FREUD_ATTACK_SHEET, action), 9)
        }
    })

    it("a second Freud reuses the texture and every animation definition", () => {
        const { scene, anims } = createCreatureScene()
        CharacterRegistry.create(name, scene, "freud-1")
        const created = anims.createCalls
        const shared = definitions(anims)
        CharacterRegistry.create(name, scene, "freud-2")
        expect(anims.createCalls).toBe(created)
        expect(definitions(anims)).toEqual(shared)
        expect(CreatureVisualRegistry.get(name)?.textureKey).toBe(name)
    })

    it("fights empty-handed: no weapon in any clip, the conjured dagger only before the release", () => {
        const { rig, skin, poses } = entry
        // No weapon bone, no blade, no slash trails: the kit is the body alone.
        expect(rig.bones.map((bone) => bone.name)).not.toContain("weapon")
        expect(skin.parts.filter((part) => /-(blade|sweep|hook|glint)$/.test(part.id))).toEqual([])
        for (const effect of ["dagger", "release"]) {
            const effectParts = skin.parts.filter((part) => part.id.endsWith(`-${effect}`))
            expect(effectParts.map((part) => part.view).sort(), effect).toEqual(["back", "front", "side"])
            for (const part of effectParts) {
                expect(part.layer, part.id).toBe("fx")
                expect(part.effect, part.id).toBe(effect)
                expect(part.bone, part.id).toBe("handL")
                expect(skin.drawOrder[part.view]).toContain(part.id)
            }
        }
        const effect = (pose: string, name: string) => poses[pose]?.effects?.[name] ?? 0
        for (const clip of skin.clips) {
            const frames = clip.frames
            for (const frame of frames) expect(poses[frame.pose], `${clip.action} ${frame.pose}`).toBeDefined()
            if (!(LEGACY_ATTACK_ACTIONS as readonly string[]).includes(clip.action)) {
                // Idle, walking and casting: empty hands in every frame.
                for (const frame of frames) {
                    expect(effect(frame.pose, "dagger"), `${clip.action} ${frame.pose}`).toBe(0)
                    expect(effect(frame.pose, "release"), `${clip.action} ${frame.pose}`).toBe(0)
                }
                continue
            }
            const impact = frames.findIndex((frame) => frame.impact)
            expect(impact, clip.action).toBeGreaterThan(0)
            // Conjured before the release...
            expect(frames.slice(0, impact).some((frame) => effect(frame.pose, "dagger") > 0), clip.action).toBe(true)
            frames.slice(0, impact).forEach((frame) => expect(effect(frame.pose, "release"), `${clip.action} ${frame.pose}`).toBe(0))
            // ...released on the impact frame, when the game throws the Soul Knife, and gone from the hand after it.
            expect(effect(frames[impact].pose, "release"), clip.action).toBeGreaterThan(0)
            frames.slice(impact).forEach((frame) => expect(effect(frame.pose, "dagger"), `${clip.action} ${frame.pose}`).toBe(0))
        }
    })
})

describe("Psychic Blades from the atlas and the legacy sheet (GRI-68)", () => {
    it.each(["atlas", "legacy"] as const)("%s: each attack throws one Soul Knife from Freud, on its impact frame", (visual) => {
        if (visual === "legacy") CreatureVisualRegistry.register(name, migratedCreatureVisual(name, new Set([name])))
        const { scene, anims } = createCreatureScene({ state: "fighting" })
        const freud = CharacterRegistry.create(name, scene, "freud-blades")
        const target = MonsterRegistry.create("zombie", scene)
        freud.target = target
        freud.setPosition(140, 200)
        vi.spyOn(freud, "updateFacingDirection").mockImplementation(() => undefined)
        const thrown: SoulKnife[] = []
        const fire = vi.spyOn(SoulKnife.prototype, "fire").mockImplementation(function (this: SoulKnife) {
            thrown.push(this)
            return this
        })
        const weightedPick = vi.spyOn(Phaser.Math.RND, "weightedPick")
        const plays = observePlays(freud)

        const played: string[] = []
        for (let attack = 0; attack < 4; attack++) {
            freud.startAttack()
            const { key } = plays.at(-1)!
            const action = LEGACY_ATTACK_ACTIONS.find((candidate) => key === creatureAnimationKey(name, candidate, freud.facing))!
            expect(action, key).toBeDefined()
            played.push(action)
            const impact = FREUD_ATTACK_SHEET.rows![action].impactFrame
            expect(freud.getAttackAnimationImpactFrame(action)).toBe(impact)
            const before = fire.mock.calls.length
            const frames = anims.get(key).frames.length
            for (let index = 1; index <= frames; index++) {
                freud.emit("animationupdate", { key }, { index })
                expect(fire.mock.calls.length - before).toBe(Number(index >= impact))
            }
            expect(thrown.at(-1)).toMatchObject({ x: freud.x, y: freud.y, owner: freud })
            freud.emit("animationcomplete")
        }
        // Both attacks play, alternated without the gameplay generator, in either visual.
        expect(new Set(played)).toEqual(new Set(LEGACY_ATTACK_ACTIONS))
        expect(weightedPick).not.toHaveBeenCalled()
    })
})

describe("returning Freud to his LPC sheet (GRI-68)", () => {
    it("the legacy choice loads both legacy sheets and plays each attack from its own 128x128 row with its origin and body", () => {
        const legacy = migratedCreatureVisual(name, new Set([name]))
        expect(legacy).toBeInstanceOf(SpritesheetCreatureVisualDefinition)
        expect(legacy).not.toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        const load = { atlas: vi.fn(), json: vi.fn(), spritesheet: vi.fn() }
        legacy.preload({ load } as unknown as Phaser.Scene)
        expect(load.atlas).not.toHaveBeenCalled()
        expect(load.spritesheet).toHaveBeenCalledWith(name, expect.stringContaining("spritesheets/characters/freud.png"), expect.objectContaining({ frameWidth: 64 }))
        expect(load.spritesheet).toHaveBeenCalledWith(FREUD_ATTACK_SHEET.textureKey, expect.stringContaining(FREUD_ATTACK_SHEET.path), { frameWidth: FREUD_ATTACK_SHEET.frameSize })

        CreatureVisualRegistry.register(name, legacy)
        const { scene, anims } = createCreatureScene()
        const freud = CharacterRegistry.create(name, scene, "freud-legacy")
        for (const action of LEGACY_ATTACK_ACTIONS) {
            const row = FREUD_ATTACK_SHEET.rows![action]
            expect(freud.getAttackAnimationImpactFrame(action)).toBe(row.impactFrame)
            for (const [column, direction] of directions.entries()) {
                const frames = anims.get(creatureAnimationKey(name, action, direction)).frames
                const first = row.startingFrame + column * FREUD_ATTACK_SHEET.totalFramesPerRow
                expect(new Set(frames.map((frame) => frame.textureKey))).toEqual(new Set([FREUD_ATTACK_SHEET.textureKey]))
                expect(frames.map((frame) => frame.textureFrame)).toEqual(Array.from({ length: row.usedFramesPerRow }, (_, index) => first + index))
            }
        }
        expect(anims.exists(creatureAnimationKey(name, "casting", "down"))).toBe(false)

        const setOrigin = vi.fn()
        const setOffset = vi.fn()
        Object.assign(freud, { setOrigin, body: { setOffset } })
        for (const action of LEGACY_ATTACK_ACTIONS) {
            freud.emit("animationstart", { key: creatureAnimationKey(name, "walking", "down") })
            expect(setOrigin).toHaveBeenLastCalledWith(0.5, 0.75)
            expect(setOffset).toHaveBeenLastCalledWith(0, 0)
            freud.emit("animationstart", { key: creatureAnimationKey(name, action, "left") })
            expect(setOrigin).toHaveBeenLastCalledWith(FREUD_ATTACK_SHEET.origin.x, FREUD_ATTACK_SHEET.origin.y)
            expect(setOffset).toHaveBeenLastCalledWith(FREUD_ATTACK_SHEET.bodyOffset.x, FREUD_ATTACK_SHEET.bodyOffset.y)
        }
        freud.emit("destroy")
        expect(freud.listenerCount("animationstart")).toBe(0)
    })
})
