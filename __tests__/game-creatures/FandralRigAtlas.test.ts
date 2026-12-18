import { standardClips } from "../support/rigClips"
import { creatureRig, CREATURE_RIG_CATALOG } from "../../src/game/creature/visual/CreatureRigCatalog"
import { EventEmitter } from "node:events"
import { afterEach, describe, expect, it, vi } from "vitest"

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

// The damage numbers stay real; the spy only lets the test see each one the player is shown.
vi.mock("../../src/game/ui/DamageNumbers", async (importOriginal) => {
    const actual = (await importOriginal()) as typeof import("../../src/game/ui/DamageNumbers")
    return { ...actual, showDamageText: vi.fn(actual.showDamageText) }
})

import { Game } from "../../src/game/scenes/Game"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { Fandral } from "../../src/game/creature/classes/Fandral"
import { FANDRAL_FLAME_SLASH_IMPACT_PROGRESS } from "../../src/game/creature/classes/FandralFlameSlash"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { showDamageText } from "../../src/game/ui/DamageNumbers"
import type { Creature } from "../../src/game/creature/Creature"
import { createCombatArena } from "../support/combatArena"
import { createCreatureScene } from "../support/creatureWorld"
import { permissive } from "../support/phaserRuntimeStub"
import type { FakeAnimationManager } from "../support/fakeAnimationManager"

void Game

const directions = ["up", "left", "down", "right"] as const
const actions = ["idle", "walking", "attacking1", "attacking2", "casting"] as const

function fandralDefinitions(manager: FakeAnimationManager) {
    return [...manager.animations.entries()].filter(([key]) => String(key).startsWith("fandral-")).map(([key, animation]) => `${String(key)} ${JSON.stringify(animation)}`)
}

type SlashTween = { onUpdate: (tween: { getValue: () => number }) => void; onComplete: () => void; onStop?: () => void }

const CELL = 64
const TARGET_CELL = { col: 3, row: 2 }

/**
 * Fandral one cell left of a zombie, in a fighting arena with a real grid geometry (cells of CELL px),
 * a graphics double that records every drawn segment and a recorded counter tween. The slash runs
 * for real: target cells, hit bounds, damage and burn.
 */
function flameSlashArena() {
    const arena = createCombatArena()
    const events = new EventEmitter()
    const drawn: { x: number; y: number }[] = []
    const graphic = Object.assign(new EventEmitter(), {
        active: true,
        destroyed: false,
        setDepth() {
            return graphic
        },
        setBlendMode() {
            return graphic
        },
        clear() {
            drawn.length = 0
        },
        lineStyle() {},
        lineBetween(x1: number, y1: number, x2: number, y2: number) {
            drawn.push({ x: x1, y: y1 }, { x: x2, y: y2 })
        },
        destroy() {
            graphic.active = false
            graphic.destroyed = true
            graphic.emit("destroy")
        },
    })
    const counters: SlashTween[] = []
    const center = (cell: { col: number; row: number }) => ({ x: cell.col * CELL + CELL / 2, y: cell.row * CELL + CELL / 2 })
    const targetAt = center(TARGET_CELL)
    const zombie = arena.addEnemy(MonsterRegistry.create("zombie", arena.scene), targetAt.x, targetAt.y)
    const fandral = arena.addPlayer(CharacterRegistry.create("fandral", arena.scene, "fandral-slash") as Fandral, targetAt.x - CELL, targetAt.y)
    // The stub body has no position: give the zombie the body the arcade world would (centered on it).
    Object.assign(zombie.body!, { x: zombie.x - zombie.body!.width / 2, y: zombie.y - zombie.body!.height / 2 })
    // Every hit effect the scene is asked to play, with where it was asked for.
    const hitFx: { type: string; x: number; y: number; owner: Creature }[] = []
    // Created after the combatants, whose HUD builds on the permissive `add`.
    Object.assign(arena.scene, {
        onHitFx: (type: string, x: number, y: number, owner: Creature) => void hitFx.push({ type, x, y, owner }),
        events,
        perRoundFx: { add() {} },
        add: permissive({ graphics: () => graphic }),
        grid: permissive({
            cols: 8,
            rows: 6,
            cellW: CELL,
            cellH: CELL,
            worldToCell: (x: number, y: number) => ({ col: Math.floor(x / CELL), row: Math.floor(y / CELL) }),
            cellToCenter: (col: number, row: number) => center({ col, row }),
            getBandForRow: () => null,
            updateCharacterCount() {},
        }),
    })
    Object.assign(arena.scene.tweens, {
        addCounter: (config: SlashTween) => {
            counters.push(config)
            return permissive({ stop: () => config.onStop?.() })
        },
    })
    fandral.target = zombie
    vi.spyOn(fandral, "isInAttackRange").mockReturnValue(true)
    // Spied through: the real hit runs.
    const hits = vi.spyOn(fandral as unknown as { hitFlameSlashBounds: (bounds: unknown, multiplier: number) => void }, "hitFlameSlashBounds")
    vi.mocked(showDamageText).mockClear()
    return { arena, events, graphic, drawn, counters, fandral, zombie, targetAt, hits, hitFx }
}

afterEach(() => vi.restoreAllMocks())

describe("Fandral plays his rig atlas (GRI-69)", () => {
    it("is registered with the character SVG atlas, next to fandral.svg, under his own texture key", () => {
        const visual = CreatureVisualRegistry.get("fandral")
        expect(visual).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        expect(visual?.textureKey).toBe("fandral")
        expect(visual?.initialFrame).toBe("idle_down_0")

        const preloaded: string[] = []
        visual!.preload({ load: { atlas: (_key: string, texture: string, json: string) => preloaded.push(texture, json), json: () => undefined, svg: (_key: string, path: string) => preloaded.push(path) } } as unknown as Phaser.Scene)
        const paths = creatureRig("fandral")
        expect(paths).toMatchObject({ texturePath: "spritesheets/characters/fandral.png", atlasPath: "spritesheets/characters/fandral.json" })
        expect(preloaded.map((path) => path.split("?")[0])).toEqual([paths.texturePath, paths.atlasPath])
    })

    it("repeated Fandrals in combat share one texture and one set of animations", () => {
        const { scene, anims } = createCreatureScene()
        CharacterRegistry.create("fandral", scene, "fandral-1")
        for (const action of actions) {
            for (const direction of directions) {
                const animation = anims.get(creatureAnimationKey("fandral", action, direction))
                expect(animation, `${action} ${direction}`).toBeDefined()
                expect(new Set(animation.frames.map((frame) => frame.textureKey))).toEqual(new Set(["fandral"]))
            }
        }
        const created = anims.createCalls
        const shared = fandralDefinitions(anims)
        for (let copy = 2; copy <= 4; copy++) CharacterRegistry.create("fandral", scene, `fandral-${copy}`)
        expect(anims.createCalls).toBe(created)
        expect(fandralDefinitions(anims)).toEqual(shared)
    })
})

describe("the Flame Slash on the atlas (GRI-69)", () => {
    it("draws its claws over the target's cell and damages the target once, when the sweep reaches its impact", () => {
        const { arena, graphic, drawn, counters, fandral, zombie, targetAt, hits, hitFx } = flameSlashArena()
        const damageTexts = vi.mocked(showDamageText)
        expect(arena.scene.state).toBe("fighting")
        const healthBefore = zombie.health
        expect(fandral.castAbility()).toBe(true)
        expect(fandral.casting).toBe(true)
        expect(counters).toHaveLength(1)
        const [slash] = counters

        // Before the impact: claws drawn, no damage yet. At mid-sweep the claws cross the target's cell.
        const midSweep = Math.min(0.5, FANDRAL_FLAME_SLASH_IMPACT_PROGRESS / 2)
        slash.onUpdate({ getValue: () => midSweep })
        expect(hits).not.toHaveBeenCalled()
        expect(zombie.health).toBe(healthBefore)
        expect(damageTexts).not.toHaveBeenCalled()
        expect(hitFx).toEqual([])
        expect(drawn.length).toBeGreaterThan(0)
        const centroid = { x: drawn.reduce((sum, point) => sum + point.x, 0) / drawn.length, y: drawn.reduce((sum, point) => sum + point.y, 0) / drawn.length }
        expect(Math.abs(centroid.x - targetAt.x)).toBeLessThan(CELL / 2)
        expect(Math.abs(centroid.y - targetAt.y)).toBeLessThan(CELL / 2)

        slash.onUpdate({ getValue: () => FANDRAL_FLAME_SLASH_IMPACT_PROGRESS })
        expect(hits).toHaveBeenCalledTimes(1)
        const healthAfterImpact = zombie.health
        expect(healthAfterImpact).toBeLessThan(healthBefore)
        // The same impact shows the player its feedback on the target: one fire damage number at the
        // target with the health it lost, and one fire hit effect played on the target where it stands.
        expect(damageTexts).toHaveBeenCalledTimes(1)
        const [textScene, textX, textY, textValue, textOptions] = damageTexts.mock.calls[0]
        expect(textScene).toBe(arena.scene)
        expect({ x: textX, y: textY }).toEqual({ x: zombie.x, y: zombie.y })
        expect(textValue).toBe(Math.round(healthBefore - healthAfterImpact))
        expect(textOptions).toMatchObject({ type: "fire" })
        expect(hitFx).toHaveLength(1)
        expect(hitFx[0]).toEqual({ type: "fire", x: zombie.x, y: zombie.y, owner: zombie })
        expect({ x: zombie.x, y: zombie.y }).toEqual(targetAt)

        // The rest of the sweep and its end land nothing more.
        slash.onUpdate({ getValue: () => 1 })
        slash.onComplete()
        expect(hits).toHaveBeenCalledTimes(1)
        expect(zombie.health).toBe(healthAfterImpact)
        expect(damageTexts).toHaveBeenCalledTimes(1)
        expect(hitFx).toHaveLength(1)
        expect(graphic.destroyed).toBe(true)
        expect(fandral.casting).toBe(false)
    })

    it("cleans its graphic, tween and listeners when the round changes mid-sweep", () => {
        const { events, graphic, counters, fandral } = flameSlashArena()
        fandral.castAbility()
        expect(events.listenerCount("gamestate")).toBeGreaterThan(0)
        counters[0].onUpdate({ getValue: () => FANDRAL_FLAME_SLASH_IMPACT_PROGRESS / 2 })

        events.emit("gamestate", "idle")
        expect(graphic.destroyed).toBe(true)
        expect(fandral.casting).toBe(false)
        expect(events.listenerCount("gamestate")).toBe(0)
        expect(fandral.listenerCount("died")).toBe(0)
    })
})
