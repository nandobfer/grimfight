import { afterEach, describe, expect, it, vi } from "vitest"

// GRI-65: Chichi, the first character migrated from an LPC sheet, plays her rig atlas in combat.
// Her Ki Clone is another Chichi: translucent, on the same texture and the same animations, in every
// placement. The reversal plays the LPC rows again. Real creatures on the Phaser runtime stub.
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
 * Chichi on her atlas through an explicit migration list, whatever the real list says: removing her
 * entry to revert her for good leaves this configuration tested. Every lookup goes through it.
 */
vi.mock("../../src/game/creature/visual/CreatureVisualMigration", async (importOriginal) => {
    const actual = await importOriginal<typeof import("../../src/game/creature/visual/CreatureVisualMigration")>()
    const chichi = { name: "chichi", kind: "character", legacy: "lpc" } as const
    const list = [...actual.RIG_ATLAS_MIGRATIONS.filter((migration) => migration.name !== "chichi"), chichi]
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
import { Chichi } from "../../src/game/creature/classes/Chichi"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { rigAtlasMigration, rigAtlasPaths } from "../../src/game/creature/visual/CreatureVisualMigration"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { LPC_SPRITESHEET_ANIMATIONS } from "../../src/game/creature/visual/LpcSpritesheetLayout"
import { migratedCreatureVisual, RIG_ATLAS_INITIAL_FRAME } from "../../src/game/creature/visual/migratedCreatureVisual"
import { SpritesheetCreatureVisualDefinition, SvgSpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { createCombatArena } from "../support/combatArena"
import { WindRazor } from "../../src/game/objects/Projectile/WindRazor"
import { RenewingMistChannel } from "../../src/game/fx/RenewingMistChannel"
import type { Creature } from "../../src/game/creature/Creature"
import { createCreatureScene } from "../support/creatureWorld"
import type { FakeAnimationManager } from "../support/fakeAnimationManager"

void Game

const directions = ["up", "left", "down", "right"] as const
const actions = ["idle", "walking", "attacking1", "attacking2", "casting"] as const
const placements = ["front", "middle", "back"] as const

function animsOf(scene: Game) {
    return scene.anims as unknown as FakeAnimationManager
}

function definitions(manager: FakeAnimationManager) {
    return [...manager.animations.values()].map((animation) => JSON.stringify(animation))
}

/** Chichi's own definitions (the cast also creates its FX animation once, which is not hers). */
function chichiDefinitions(manager: FakeAnimationManager) {
    return [...manager.animations.entries()].filter(([key]) => String(key).startsWith("chichi-")).map(([key, animation]) => `${String(key)} ${JSON.stringify(animation)}`)
}

/** Every Chichi animation exists and is built from the Chichi atlas texture only. */
function expectChichiAtlasAnimations(anims: FakeAnimationManager) {
    for (const action of actions) {
        for (const direction of directions) {
            const animation = anims.get(creatureAnimationKey("chichi", action, direction))
            expect(animation, `${action} ${direction}`).toBeDefined()
            expect(new Set(animation.frames.map((frame) => frame.textureKey))).toEqual(new Set(["chichi"]))
        }
    }
}

/** Chichi on the player team next to an enemy, ready to cast from the given placement. */
function chichiInCombat(placement: (typeof placements)[number]) {
    const arena = createCombatArena()
    arena.addEnemy(MonsterRegistry.create("zombie", arena.scene), 300, 0)
    arena.addEnemy(MonsterRegistry.create("skeleton", arena.scene), 600, 0)
    const chichi = arena.addPlayer(CharacterRegistry.create("chichi", arena.scene, "chichi-caster") as Chichi, 0, 0)
    chichi.target = arena.enemyTeam.getChildren()[0] as Chichi
    vi.spyOn(chichi, "getPlacement").mockReturnValue(placement)
    return { arena, chichi }
}

afterEach(() => vi.restoreAllMocks())

describe("Chichi plays her rig atlas (GRI-65)", () => {
    it("is registered with the character LPC atlas, `<name>-rig`, under her own texture key", () => {
        const visual = CreatureVisualRegistry.get("chichi")
        expect(visual).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        expect(visual?.textureKey).toBe("chichi")
        expect(visual?.initialFrame).toBe(RIG_ATLAS_INITIAL_FRAME)

        const preloaded: string[] = []
        visual!.preload({ load: { atlas: (_key: string, texture: string, json: string) => preloaded.push(texture, json), json: () => undefined } } as unknown as Phaser.Scene)
        const paths = rigAtlasPaths(rigAtlasMigration("chichi")!)
        expect(preloaded.map((path) => path.split("?")[0])).toEqual([paths.texturePath, paths.atlasPath])
        // The legacy LPC sheet keeps its own file for the reversal.
        expect(preloaded.map((path) => path.split("?")[0])).not.toContain(paths.legacyPath)
    })

    it.each(placements)("the Ki Clone cast from the %s is a translucent Chichi on the same texture, with no new animation", (placement) => {
        const { arena, chichi } = chichiInCombat(placement)
        const anims = animsOf(arena.scene)
        expectChichiAtlasAnimations(anims)
        const shared = chichiDefinitions(anims)
        // The stub sprite answers `setAlpha` dynamically; record what each Chichi is set to.
        const alphas = new Map<unknown, number>()
        Object.defineProperty(Chichi.prototype, "setAlpha", {
            configurable: true,
            value(this: Chichi, value: number) {
                alphas.set(this, value)
                return this
            },
        })
        try {
            chichi.castAbility()
        } finally {
            delete (Chichi.prototype as unknown as Record<string, unknown>).setAlpha
        }

        const clone = chichi.clone!
        expect(clone).toBeInstanceOf(Chichi)
        expect(clone.name).toBe("chichi")
        expect(alphas.get(clone)).toBeLessThan(1)
        expect(alphas.get(clone)).toBeGreaterThan(0)
        expect(alphas.has(chichi)).toBe(false)
        expect(arena.playerTeam.minions.contains(clone)).toBe(true)
        expect(chichiDefinitions(anims)).toEqual(shared)
        expect(CreatureVisualRegistry.get("chichi")).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
    })

    it("repeated casts and repeated Chichis share one set of definitions", () => {
        const { arena, chichi } = chichiInCombat("front")
        const anims = animsOf(arena.scene)
        chichi.castAbility()
        const created = anims.createCalls
        const shared = definitions(anims)

        const second = arena.addPlayer(CharacterRegistry.create("chichi", arena.scene, "chichi-second") as Chichi, 100, 0)
        second.target = chichi.target
        vi.spyOn(second, "getPlacement").mockReturnValue("middle")
        second.castAbility()
        expect(second.clone?.name).toBe("chichi")

        expect(anims.createCalls).toBe(created)
        expect(definitions(anims)).toEqual(shared)
    })
})

describe("the Ki Clone FX start from the clone (GRI-65)", () => {
    it("middle: the Ki Orb is created where the clone stands at Chichi's impact and launched from there afterwards", () => {
        const { arena, chichi } = chichiInCombat("middle")
        const fired: { owner: Creature; at: { x: number; y: number }; time: number }[] = []
        let now = 0
        const fire = WindRazor.prototype.fire
        vi.spyOn(WindRazor.prototype, "fire").mockImplementation(function (this: WindRazor, ...args: Parameters<WindRazor["fire"]>) {
            fired.push({ owner: this.owner, at: { x: this.x, y: this.y }, time: now })
            return fire.apply(this, args)
        })

        chichi.castAbility()
        const clone = chichi.clone!
        clone.target = chichi.target
        const atImpact = { x: clone.x, y: clone.y }
        // The launch delay is drawn when Chichi's attack lands: control the draw (a point inside the
        // range the game asks for, whatever that range is) and record it apart from the timer.
        // Calls in order: every draw made while the attack lands, and the delay the timer receives.
        const calls: { draw?: number; delay?: number }[] = []
        vi.spyOn(Phaser.Math, "FloatBetween").mockImplementation((min: number, max: number) => {
            const value = min + (max - min) * 0.37
            calls.push({ draw: value })
            return value
        })
        const delays: number[] = []
        const schedule = arena.scene.scheduleRoundCall.bind(arena.scene)
        vi.spyOn(arena.scene, "scheduleRoundCall").mockImplementation((delayMs: number, callback: () => void) => {
            delays.push(delayMs)
            calls.push({ delay: delayMs })
            return schedule(delayMs, callback)
        })
        chichi.landAttack()
        expect(fired).toEqual([])
        expect(delays).toHaveLength(1)
        // The timer receives exactly the value drawn right before it is scheduled.
        const scheduledAt = calls.findIndex((call) => call.delay !== undefined)
        expect(scheduledAt).toBeGreaterThan(0)
        const drawnDelay = calls[scheduledAt - 1].draw
        expect(drawnDelay).toBeDefined()
        expect(delays[0]).toBe(drawnDelay)

        const STEP = 16
        for (let index = 0; index < 120 && fired.length === 0; index++) {
            now += STEP
            arena.frame(STEP)
        }

        expect(fired).toHaveLength(1)
        expect(fired[0].owner).toBe(clone)
        expect(fired[0].at).toEqual(atImpact)
        // Launched on the first step at or after the delay drawn at the impact.
        expect(fired[0].time).toBeGreaterThanOrEqual(drawnDelay!)
        expect(fired[0].time).toBeLessThan(drawnDelay! + STEP)
        expect(clone.active).toBe(true)
    })

    it("back: the clone channels Renewing Mist from itself on the wounded ally as soon as it updates", () => {
        const { arena, chichi } = chichiInCombat("back")
        const ally = arena.addPlayer(CharacterRegistry.create("iago", arena.scene, "iago-ally"), -100, 0)
        const casters: unknown[] = []
        // Every beam stroke starts where the beam is drawn from.
        const strokeStarts: { x: number; y: number; from: { x: number; y: number } }[] = []
        const update = RenewingMistChannel.prototype.updateBeamPosition
        vi.spyOn(RenewingMistChannel.prototype, "updateBeamPosition").mockImplementation(function (this: RenewingMistChannel) {
            const caster = (this as unknown as { caster: Creature }).caster
            casters.push(caster)
            const channel = this as unknown as { moveTo: (x: number, y: number) => unknown }
            const moveTo = channel.moveTo
            channel.moveTo = (x: number, y: number) => {
                strokeStarts.push({ x, y, from: { x: caster.x, y: caster.y } })
                return moveTo.call(this, x, y)
            }
            try {
                return update.apply(this)
            } finally {
                delete (channel as Partial<typeof channel>).moveTo
            }
        })

        chichi.castAbility()
        const clone = chichi.clone!
        ally.health = ally.maxHealth / 2
        clone.target = ally
        arena.frame(16)

        expect(clone.soothingMist).toBeInstanceOf(RenewingMistChannel)
        expect(clone.soothingMist!.target).toBe(ally)
        expect(casters.length).toBeGreaterThan(0)
        expect(new Set(casters)).toEqual(new Set([clone]))
        expect(strokeStarts.length).toBeGreaterThan(0)
        // Drawn from the clone: the same point above its feet origin for every stroke.
        expect(new Set(strokeStarts.map((stroke) => `${stroke.x - stroke.from.x},${stroke.y - stroke.from.y}`)).size).toBe(1)
        expect(strokeStarts.every((stroke) => stroke.x === clone.x && stroke.y < clone.y)).toBe(true)
    })
})

describe("returning Chichi to her LPC sheet (GRI-65)", () => {
    const registered = CreatureVisualRegistry.get("chichi")!
    afterEach(() => CreatureVisualRegistry.register("chichi", registered))

    it("the legacy choice plays the LPC rows again under the same keys, with no casting row", () => {
        const legacy = migratedCreatureVisual("chichi", new Set(["chichi"]))
        expect(legacy).toBeInstanceOf(SpritesheetCreatureVisualDefinition)
        expect(legacy).not.toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        expect(legacy.textureKey).toBe("chichi")

        CreatureVisualRegistry.register("chichi", legacy)
        const { scene, anims } = createCreatureScene()
        CharacterRegistry.create("chichi", scene, "chichi-legacy")

        for (const animation of LPC_SPRITESHEET_ANIMATIONS) {
            for (const direction of directions) expect(anims.exists(creatureAnimationKey("chichi", animation.key, direction))).toBe(true)
        }
        expect(anims.exists(creatureAnimationKey("chichi", "casting", "down"))).toBe(false)
        expect(anims.get(creatureAnimationKey("chichi", "walking", "down")).frames).toHaveLength(LPC_SPRITESHEET_ANIMATIONS.find((entry) => entry.key === "walking")!.usedFramesPerRow)
    })
})
