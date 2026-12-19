import { standardImpacts, shortIdleClips } from "../support/rigClips"
import { creatureRig, characterPortraitPath } from "../../src/game/creature/visual/CreatureRigCatalog"
import { afterEach, describe, expect, it, vi } from "vitest"
import { existsSync } from "node:fs"
import { join } from "node:path"

const { phaser, FakeEmitter, FakeGroup } = await vi.hoisted(async () => {
    // Load the group helpers before installing the creature runtime: fakePhaser also sets globalThis.Phaser.
    const { FakeEmitter, FakeGroup } = await import("../support/fakePhaser")
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    ;(globalThis as Record<string, unknown>).Phaser = runtime
    return { phaser: runtime, FakeEmitter, FakeGroup }
})

vi.mock("phaser", () =>
    new Proxy(
        { __esModule: true },
        {
            get: (target, key) => (key === "default" ? phaser : key in target ? Reflect.get(target, key) : phaser[key]),
            has: () => true,
        }
    )
)

import "../../src/game/scenes/Game"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { attackVariantAt } from "../../src/game/creature/AttackVariant"
import { Ragnaros } from "../../src/game/creature/classes/Ragnaros"
import { RAGNAROS_LAVA_RETALIATION_RANGE } from "../../src/game/creature/classes/RagnarosLavaRetaliation"
import { ragnarosVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"
import { EventBus } from "../../src/game/tools/EventBus"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { CombatClock } from "../../src/game/systems/CombatClock"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { getJsonAtlasImpactFrames, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { createCombatArena } from "../support/combatArena"
import { committedAtlasJson } from "../support/creatureWorld"
import type { FakeAnimationManager } from "../support/fakeAnimationManager"

const attacks = ["attacking1", "attacking2"] as const
const registered = CreatureVisualRegistry.get("ragnaros")!

afterEach(() => {
    EventBus.emit("gamestate", "idle")
    CreatureVisualRegistry.register("ragnaros", registered)
    vi.restoreAllMocks()
})

/** Every function of the gameplay RNG, spied: none may run for the visual choice. */
function spyGameplayRng() {
    const rnd = (phaser as unknown as { Math: { RND: Record<string, unknown> } }).Math.RND
    return Object.keys(rnd)
        .filter((key) => typeof rnd[key] === "function")
        .map((key) => vi.spyOn(rnd as Record<string, (...args: unknown[]) => unknown>, key))
}

function lavaArena() {
    const arena = createCombatArena()
    const { scene } = arena
    const events = new FakeEmitter()
    const perRoundFx = new FakeGroup()
    Object.assign(scene, { events, perRoundFx, combatClock: new CombatClock() })
    const sprites = vi.spyOn(scene.add, "sprite")
    const rag = arena.addPlayer(CharacterRegistry.create("ragnaros", scene, "rag"), 100, 100)
    function onlySprite(key: string) {
        const matches = sprites.mock.calls.flatMap((args, i) => args[2] === key ? [sprites.mock.results[i].value] : [])
        expect(matches).toHaveLength(1)
        return matches[0] as Phaser.GameObjects.Sprite
    }
    return { arena, scene, events, perRoundFx, rag, onlySprite }
}

describe("Ragnaros on the rig atlas (GRI-71)", () => {
    it("creates one body loop through the registry and keeps it attached until destruction", () => {
        const { rag, events, onlySprite } = lavaArena()
        const body = onlySprite(ragnarosVisuals.body.textureKey)
        for (const y of [180, 250]) {
            rag.refreshStats()
            rag.setPosition(225, y)
            events.emit("postupdate")
            expect(onlySprite(ragnarosVisuals.body.textureKey)).toBe(body)
            expect([body.active, body.visible, body.x, body.y]).toEqual([true, true, rag.x, rag.y])
        }
        const destroyed = vi.fn()
        body.once("destroy", destroyed)
        rag.destroy()
        expect(destroyed).toHaveBeenCalledTimes(1)
        expect(body.active).toBe(false)
    })

    it("disposes the active retaliation through the round group without idle and keeps the body loop", () => {
        const { arena, scene, events, perRoundFx, rag, onlySprite } = lavaArena()
        const enemy = arena.addEnemy(MonsterRegistry.create("skeleton", scene), 150, 86)
        const body = onlySprite(ragnarosVisuals.body.textureKey)
        const shutdown = events.listenerCount("shutdown")
        const states = EventBus.listenerCount("gamestate")
        rag.takeDamage(1, enemy, "true")
        const cone = onlySprite(ragnarosVisuals.cone.textureKey)
        expect(cone.active).toBe(true)
        expect(perRoundFx.children.has(cone)).toBe(true)
        const emit = vi.spyOn(EventBus, "emit")
        scene.disposeRoundResources()
        expect(emit).not.toHaveBeenCalledWith("gamestate", "idle")
        expect(scene.state).toBe("fighting")
        expect(perRoundFx.children.size).toBe(0)
        expect(cone.active).toBe(false)
        expect(cone.listenerCount("animationcomplete")).toBe(0)
        expect(cone.listenerCount("animationstop")).toBe(0)
        expect(events.listenerCount("shutdown")).toBe(shutdown)
        expect(EventBus.listenerCount("gamestate")).toBe(states)
        rag.setPosition(200, 200)
        events.emit("postupdate")
        expect([body.active, body.x, body.y]).toEqual([true, rag.x, rag.y])
        rag.destroy()
    })

    it("alternates the two strikes per unit without drawing from the gameplay RNG", () => {
        const arena = createCombatArena()
        const ragnaros = arena.addPlayer(CharacterRegistry.create("ragnaros", arena.scene, "ragnaros-a")) as Ragnaros
        const other = arena.addPlayer(CharacterRegistry.create("ragnaros", arena.scene, "ragnaros-b")) as Ragnaros
        const draws = spyGameplayRng()

        const played = Array.from({ length: 6 }, () => ragnaros.getAttackingAnimation())
        played.forEach((animation, index) => expect(animation).toBe(attackVariantAt(index)))
        expect(new Set(played)).toEqual(new Set(attacks))
        expect(other.getAttackingAnimation()).toBe(attackVariantAt(0))
        for (const draw of draws) expect(draw).not.toHaveBeenCalled()
    })

    it("each strike lands once, on the impact frame of its visual; repeated units add no animation", () => {
        const arena = createCombatArena()
        const { scene } = arena
        const ragnaros = arena.addPlayer(CharacterRegistry.create("ragnaros", scene, "ragnaros"), 0, 0) as Ragnaros
        const anims = scene.anims as unknown as FakeAnimationManager
        const created = anims.createCalls
        arena.addPlayer(CharacterRegistry.create("ragnaros", scene, "second-ragnaros"), 200, 0)
        expect(anims.createCalls).toBe(created)

        const target = arena.addEnemy(MonsterRegistry.create("skeleton", scene), 40, 0)
        ragnaros.target = target
        const impacts = getJsonAtlasImpactFrames(committedAtlasJson("ragnaros-atlas-data") as JsonAtlasData)
        let frame = 0
        const landed: number[] = []
        const landAttack = ragnaros.landAttack.bind(ragnaros)
        vi.spyOn(ragnaros, "landAttack").mockImplementation(() => {
            landed.push(frame)
            landAttack()
        })

        for (const [attack, action] of ["attacking1", "attacking2", "attacking1"].entries()) {
            landed.length = 0
            ragnaros.attacking = false
            ragnaros.startAttack()
            const key = arena.lastPlay(ragnaros)!
            expect(key, `attack ${attack}`).toBe(`ragnaros-${action}-${ragnaros.facing}`)
            const impact = impacts.get(action)!
            expect(ragnaros.getAttackAnimationImpactFrame(action)).toBe(impact)
            const frames = anims.get(key).frames.length
            for (frame = 1; frame <= frames; frame++) ragnaros.emit("animationupdate", { key }, { index: frame })
            ragnaros.emit("animationcomplete", { key })
            expect(landed, `attack ${attack} lands once on its impact`).toEqual([impact])
        }
    })

    it("Lava Retaliation erupts at the attacker and burns the enemies in front of him, never those behind", () => {
        const arena = createCombatArena()
        const { scene } = arena
        // The retaliation cooldown runs on combat time, as in the game.
        Object.assign(scene, { combatClock: new CombatClock() })
        const ragnaros = arena.addPlayer(CharacterRegistry.create("ragnaros", scene, "ragnaros"), 0, 0) as Ragnaros
        const attacker = arena.addEnemy(MonsterRegistry.create("skeleton", scene), RAGNAROS_LAVA_RETALIATION_RANGE / 2, 0)
        const behind = arena.addEnemy(MonsterRegistry.create("skeleton", scene), -RAGNAROS_LAVA_RETALIATION_RANGE / 2, 0)
        const casts: unknown[] = []
        ragnaros.on("cast", () => casts.push(ragnaros.target))
        const before = { attacker: attacker.health, behind: behind.health }

        ragnaros.takeDamage(attacker.attackDamage, attacker, "physical")

        expect(casts).toEqual([attacker])
        expect(attacker.health).toBeLessThan(before.attacker)
        expect(behind.health).toBe(before.behind)
    })

    it.each([0, 1, 2, 3, 4, 5, 6, 7])("anchors the cone at the chest toward heading %i/8", (i) => {
        const arena = createCombatArena()
        const { scene } = arena
        Object.assign(scene, { combatClock: new CombatClock() })
        const rag = arena.addPlayer(new Ragnaros(scene, "rag"), 100, 100)
        const angle = i * Math.PI / 4
        const enemy = arena.addEnemy(MonsterRegistry.create("skeleton", scene), 100 + 50 * Math.cos(angle), 86 + 50 * Math.sin(angle))
        const sprites = vi.spyOn(scene.add, "sprite")
        rag.takeDamage(1, enemy, "true")
        const { textureKey, firstFrame } = ragnarosVisuals.cone
        expect(sprites).toHaveBeenCalledWith(100, 86, textureKey, firstFrame)
        const cone = sprites.mock.results[sprites.mock.calls.findIndex(args => args[2] === textureKey)].value
        expect(Math.cos(cone.rotation)).toBeCloseTo(Math.cos(angle))
        expect(Math.sin(cone.rotation)).toBeCloseTo(Math.sin(angle))
        expect(cone.scaleX * scene.textures.get(textureKey).customData.meta.resolution).toBeCloseTo(1)
    })

    it("shows the rig portrait with the atlas ", () => {
        expect(characterPortraitPath("ragnaros")).toBe("portraits/ragnaros-rig.webp")
    })
})
