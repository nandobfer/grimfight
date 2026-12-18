import { afterEach, describe, expect, it, vi } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"

// GRI-55: Statikk plays his rig atlas in combat, and the debug choice brings back his LPC sheet with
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
 * Statikk on his atlas through an explicit migration list, whatever the real list says: removing his
 * entry to revert him for good leaves this configuration tested. Every lookup goes through it.
 */
vi.mock("../../src/game/creature/visual/CreatureVisualMigration", async (importOriginal) => {
    const actual = await importOriginal<typeof import("../../src/game/creature/visual/CreatureVisualMigration")>()
    const statikk = { name: "statikk", kind: "character", legacy: "lpc" } as const
    const list = [...actual.RIG_ATLAS_MIGRATIONS.filter((migration) => migration.name !== "statikk"), statikk]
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
import { LEGACY_ATTACK_ACTIONS, legacyAttackImpactFraction, STATIKK_ATTACK_SHEET } from "../../src/game/creature/visual/LegacyAttackSheets"
import { migratedCreatureVisual, RIG_ATLAS_INITIAL_FRAME } from "../../src/game/creature/visual/migratedCreatureVisual"
import { SpritesheetCreatureVisualDefinition, SvgSpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { LightningBolt } from "../../src/game/objects/Projectile/Lightningbolt"
import { CREATURE_RIGS } from "../../scripts/creature-rig/creatures"
import { clipImpactFraction, expandClip } from "../../scripts/creature-rig/clips"
import { createCreatureScene } from "../support/creatureWorld"
import type { FakeAnimationManager } from "../support/fakeAnimationManager"

void Game

const name = "statikk"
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

describe("Statikk plays his rig atlas (GRI-55)", () => {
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
        expect(paths.legacyPath).toBe("spritesheets/characters/statikk.png")
        expect(paths.texturePath).not.toBe(paths.legacyPath)
    })

    it("the Preloader no longer loads the legacy attack sheet: only the legacy visual does", () => {
        const preloader = readFileSync(join(process.cwd(), "src/game/scenes/Preloader.ts"), "utf8")
        expect(preloader).not.toContain(STATIKK_ATTACK_SHEET.textureKey)
        expect(preloader).not.toContain(STATIKK_ATTACK_SHEET.path)
    })

    it("every action and direction comes from his atlas, and each attack keeps the frame count and impact of its legacy row", () => {
        const { scene, anims } = createCreatureScene()
        const statikk = CharacterRegistry.create(name, scene, "statikk-1")
        const impacts = getJsonAtlasImpactFrames(atlas())
        for (const action of actions) {
            for (const direction of directions) {
                const animation = anims.get(creatureAnimationKey(name, action, direction))
                expect(animation, `${action} ${direction}`).toBeDefined()
                expect(new Set(animation.frames.map((frame) => frame.textureKey))).toEqual(new Set([name]))
            }
        }
        for (const action of LEGACY_ATTACK_ACTIONS) {
            const row = STATIKK_ATTACK_SHEET.rows![action]
            for (const direction of directions) expect(anims.get(creatureAnimationKey(name, action, direction)).frames).toHaveLength(row.usedFramesPerRow)
            expect(impacts.get(action)).toBe(row.impactFrame)
            expect(statikk.getAttackAnimationImpactFrame(action)).toBe(row.impactFrame)
            expect(clipImpactFraction(expandClip(entry.skin.clips.find((clip) => clip.action === action)!))).toBeCloseTo(legacyAttackImpactFraction(STATIKK_ATTACK_SHEET, action), 9)
        }
    })

    it("a second Statikk reuses the texture and every animation definition", () => {
        const { scene, anims } = createCreatureScene()
        CharacterRegistry.create(name, scene, "statikk-1")
        const created = anims.createCalls
        const shared = definitions(anims)
        CharacterRegistry.create(name, scene, "statikk-2")
        expect(anims.createCalls).toBe(created)
        expect(definitions(anims)).toEqual(shared)
        expect(CreatureVisualRegistry.get(name)?.textureKey).toBe(name)
    })

    it("carries the same kit in every clip: the sword on the weapon bone, in every view and frame", () => {
        const { rig, skin, poses } = entry
        expect(rig.bones.map((bone) => bone.name)).toContain("weapon")
        const swords = skin.parts.filter((part) => part.id.endsWith("-sword"))
        expect(swords.map((part) => part.view).sort()).toEqual(["back", "front", "side"])
        for (const part of swords) {
            expect(part.bone, part.id).toBe("weapon")
            expect(part.layer, part.id).toBe("body")
            expect(skin.drawOrder[part.view]).toContain(part.id)
        }
        for (const clip of skin.clips) {
            for (const frame of clip.frames) {
                const pose = poses[frame.pose]
                expect(pose, `${clip.action} ${frame.pose}`).toBeDefined()
                // No pose hides the sword (a zero scale on the weapon bone would drop it from the kit).
                const weapons = [pose.bones?.weapon, ...Object.values(pose.views ?? {}).map((view) => view?.weapon)]
                for (const weapon of weapons) {
                    expect(weapon?.sx ?? 1, `${clip.action} ${frame.pose}`).not.toBe(0)
                    expect(weapon?.sy ?? 1, `${clip.action} ${frame.pose}`).not.toBe(0)
                }
            }
        }
    })

    it("each slash arc belongs to its own attack and shows from the impact on, never before", () => {
        const { skin, poses } = entry
        const effect = (pose: string, effectName: string) => poses[pose]?.effects?.[effectName] ?? 0
        const arcs = { attacking1: "sweep", attacking2: "crescent" } as const
        for (const clip of skin.clips) {
            const frames = clip.frames
            const own = (arcs as Record<string, string | undefined>)[clip.action]
            for (const arc of Object.values(arcs)) {
                if (arc === own) continue
                frames.forEach((frame) => expect(effect(frame.pose, arc), `${clip.action} ${frame.pose} ${arc}`).toBe(0))
            }
            if (!own) continue
            const impact = frames.findIndex((frame) => frame.impact)
            // Two ticks of anticipation before the impact, the arc on the impact frame.
            expect(impact, clip.action).toBeGreaterThanOrEqual(2)
            frames.slice(0, impact).forEach((frame) => expect(effect(frame.pose, own), `${clip.action} ${frame.pose}`).toBe(0))
            expect(effect(frames[impact].pose, own), clip.action).toBeGreaterThan(0)
            expect(frames.length - impact - 1, clip.action).toBeGreaterThanOrEqual(1)
        }
    })
})

describe("Guinsoo's Rage from the atlas and the legacy sheet (GRI-55)", () => {
    it.each(["atlas", "legacy"] as const)("%s: every third attack launches the chain lightning from Statikk, on the impact frame", (visual) => {
        if (visual === "legacy") CreatureVisualRegistry.register(name, migratedCreatureVisual(name, new Set([name])))
        const { scene, anims } = createCreatureScene({ state: "fighting" })
        const statikk = CharacterRegistry.create(name, scene, "statikk-rage")
        // Combat stats as a round starts (ability power included), with the attack counter reset.
        statikk.refreshStats()
        const target = MonsterRegistry.create("zombie", scene)
        statikk.target = target
        // The target soaks the basic attacks (the test watches the lightning, not the kill); the
        // lightning's own hit goes through the real damage path.
        const realTakeDamage = target.takeDamage.bind(target)
        const takeDamage = vi.spyOn(target, "takeDamage").mockImplementation(((...args: Parameters<typeof target.takeDamage>) =>
            args[5] === statikk.abilityName ? realTakeDamage(...args) : 0) as never)
        statikk.setPosition(140, 200)
        vi.spyOn(statikk, "updateFacingDirection").mockImplementation(() => undefined)
        const bolts: { bolt: LightningBolt; attack: number; frame: number }[] = []
        let attack = 0
        let frame = 0
        vi.spyOn(LightningBolt.prototype, "fire").mockImplementation(function (this: LightningBolt) {
            bolts.push({ bolt: this, attack, frame })
            return this
        } as never)
        const weightedPick = vi.spyOn(Phaser.Math.RND, "weightedPick")
        const plays = observePlays(statikk)

        const played: string[] = []
        for (attack = 1; attack <= 6; attack++) {
            statikk.startAttack()
            const { key } = plays.at(-1)!
            const action = LEGACY_ATTACK_ACTIONS.find((candidate) => key === creatureAnimationKey(name, candidate, statikk.facing))!
            expect(action, key).toBeDefined()
            played.push(action)
            const impact = STATIKK_ATTACK_SHEET.rows![action].impactFrame
            expect(statikk.getAttackAnimationImpactFrame(action)).toBe(impact)
            const frames = anims.get(key).frames.length
            for (frame = 1; frame <= frames; frame++) statikk.emit("animationupdate", { key }, { index: frame })
            statikk.emit("animationcomplete")
        }
        // The lightning leaves on the third and the sixth attack, on that attack's impact frame, from Statikk.
        expect(bolts.map(({ attack }) => attack)).toEqual([3, 6])
        const hitFx = vi.spyOn(scene, "onHitFx")
        // The chain looks for its next link among Statikk's enemies: the target is the only one.
        vi.spyOn(statikk, "getEnemyTeam").mockReturnValue({ getChildren: () => [target] } as never)
        for (const { bolt, attack, frame } of bolts) {
            expect(frame, `attack ${attack}`).toBe(STATIKK_ATTACK_SHEET.rows![played[attack - 1] as "attacking1" | "attacking2"].impactFrame)
            expect(bolt).toMatchObject({ x: statikk.x, y: statikk.y })
            // The lightning reaches the target: it loses health to Guinsoo's Rage, with the hit effect on it.
            // A deep pool of health keeps the target alive through the hit (the kill is not the point here).
            target.health = 1e9
            const health = target.health
            const fx = hitFx.mock.calls.length
            bolt.onHit(target)
            const hit = takeDamage.mock.calls.at(-1)!
            expect(hit[1], `attack ${attack}`).toBe(statikk)
            expect(hit[5], `attack ${attack}`).toBe(statikk.abilityName)
            expect(hit[0], `attack ${attack}`).toBeGreaterThan(0)
            expect(target.health, `attack ${attack}`).toBeLessThan(health)
            expect(hitFx.mock.calls.slice(fx).some(([, x, y, owner]) => owner === target && x === target.x && y === target.y), `attack ${attack}`).toBe(true)
        }
        // Both attacks play, alternated per unit without the gameplay generator, in either visual.
        expect(played).toEqual(["attacking1", "attacking2", "attacking1", "attacking2", "attacking1", "attacking2"])
        expect(weightedPick).not.toHaveBeenCalled()
    })
})

describe("returning Statikk to his LPC sheet (GRI-55)", () => {
    it("the legacy choice loads both legacy sheets and plays each attack from its own 128x128 row with its origin and body", () => {
        const legacy = migratedCreatureVisual(name, new Set([name]))
        expect(legacy).toBeInstanceOf(SpritesheetCreatureVisualDefinition)
        expect(legacy).not.toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        const load = { atlas: vi.fn(), json: vi.fn(), spritesheet: vi.fn() }
        legacy.preload({ load } as unknown as Phaser.Scene)
        expect(load.atlas).not.toHaveBeenCalled()
        expect(load.spritesheet).toHaveBeenCalledWith(name, expect.stringContaining("spritesheets/characters/statikk.png"), expect.objectContaining({ frameWidth: 64 }))
        expect(load.spritesheet).toHaveBeenCalledWith(STATIKK_ATTACK_SHEET.textureKey, expect.stringContaining(STATIKK_ATTACK_SHEET.path), { frameWidth: STATIKK_ATTACK_SHEET.frameSize })

        CreatureVisualRegistry.register(name, legacy)
        const { scene, anims } = createCreatureScene()
        const statikk = CharacterRegistry.create(name, scene, "statikk-legacy")
        for (const action of LEGACY_ATTACK_ACTIONS) {
            const row = STATIKK_ATTACK_SHEET.rows![action]
            expect(statikk.getAttackAnimationImpactFrame(action)).toBe(row.impactFrame)
            for (const [column, direction] of directions.entries()) {
                const frames = anims.get(creatureAnimationKey(name, action, direction)).frames
                const first = row.startingFrame + column * STATIKK_ATTACK_SHEET.totalFramesPerRow
                expect(new Set(frames.map((frame) => frame.textureKey))).toEqual(new Set([STATIKK_ATTACK_SHEET.textureKey]))
                expect(frames.map((frame) => frame.textureFrame)).toEqual(Array.from({ length: row.usedFramesPerRow }, (_, index) => first + index))
            }
        }
        expect(anims.exists(creatureAnimationKey(name, "casting", "down"))).toBe(false)

        const setOrigin = vi.fn()
        const setOffset = vi.fn()
        Object.assign(statikk, { setOrigin, body: { setOffset } })
        for (const action of LEGACY_ATTACK_ACTIONS) {
            statikk.emit("animationstart", { key: creatureAnimationKey(name, "walking", "down") })
            expect(setOrigin).toHaveBeenLastCalledWith(0.5, 0.75)
            expect(setOffset).toHaveBeenLastCalledWith(0, 0)
            statikk.emit("animationstart", { key: creatureAnimationKey(name, action, "left") })
            expect(setOrigin).toHaveBeenLastCalledWith(STATIKK_ATTACK_SHEET.origin.x, STATIKK_ATTACK_SHEET.origin.y)
            expect(setOffset).toHaveBeenLastCalledWith(STATIKK_ATTACK_SHEET.bodyOffset.x, STATIKK_ATTACK_SHEET.bodyOffset.y)
        }
        statikk.emit("destroy")
        expect(statikk.listenerCount("animationstart")).toBe(0)
    })
})
