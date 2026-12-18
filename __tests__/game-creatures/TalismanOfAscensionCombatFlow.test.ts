import { EventEmitter } from "node:events"
import { beforeEach, describe, expect, it, vi } from "vitest"

const phaser = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    ;(globalThis as Record<string, unknown>).Phaser = runtime
    return { runtime }
})
vi.mock("phaser", () => {
    const runtime = phaser.runtime
    return new Proxy({ __esModule: true }, {
        get: (target, key) => (key === "default" ? runtime : key in target ? Reflect.get(target, key) : runtime[key]),
        has: () => true,
    })
})
vi.mock("../../src/game/fx/MagicCircleFx", () => ({ MagicCircleFx: vi.fn() }))

import { Game } from "../../src/game/scenes/Game"
import { MagicCircleFx } from "../../src/game/fx/MagicCircleFx"
import { Barbarian } from "../../src/game/creature/classes/Barbarian"
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import { CombatClock } from "../../src/game/systems/CombatClock"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { ASCENSION_SCALE } from "../../src/game/systems/Items/artifact/TalismanOfAscensionRules"
import { createCombatArena } from "../support/combatArena"

void Game
const key = "talismanofascension"
beforeEach(() => vi.clearAllMocks())

function setup(copies = 1) {
    const arena = createCombatArena({ state: "idle" })
    const { scene } = arena
    const events = new EventEmitter()
    Object.assign(scene, { events, combatClock: new CombatClock() })
    const holder = arena.addPlayer(new Barbarian(scene, "talisman-barbarian"), 0, 0)
    const enemy = arena.addEnemy(new Skeleton(scene), 260, 0)
    Object.assign(holder, { baseMaxHealth: 100, baseAttackDamage: 100, baseAbilityPower: 100, baseAttackSpeed: 0.75, baseCritChance: 0.25 })
    const items = Array.from({ length: copies }, () => ItemRegistry.create(key, scene))
    for (const item of items) holder.equipItem(item, true)
    holder.refreshStats()
    const advance = (ms: number) => {
        scene.combatClock.advance(ms)
        events.emit("update", scene.combatClock.nowMs, ms)
    }
    const start = () => expect(scene.startRound()).toBe(true)
    const end = () => {
        scene.roundFlow.requestEnd()
        scene.roundFlow.reset()
        holder.team.reset()
    }
    return { scene, holder, enemy, items, events, advance, start, end }
}

describe("Talisman Of Ascension in combat", () => {
    it("describes the registered artifact and its relative crit bonus", () => {
        expect(ItemRegistry.artifacts()).toContain(key)
        const description = ItemRegistry.describe(key).descriptionLines.join(" ")
        expect(description).toContain("20% relative crit chance")
        expect(description).toContain("20 seconds in combat, these bonuses triple to 60%")
    })

    it("counts only combat and triples its own bonus, preserving wounds and unrelated AD", () => {
        const { holder, advance, start } = setup()
        advance(30_000)
        expect(holder.attackDamage).toBe(120)
        start()
        const scale = holder.scale
        advance(19_999)
        expect(holder).toMatchObject({ maxHealth: 120, health: 120, attackDamage: 120, abilityPower: 120 })
        expect(holder.critChance).toBeCloseTo(0.3)
        expect(MagicCircleFx).not.toHaveBeenCalled()
        holder.health /= 2
        holder.addStatValue("attackDamage", 30)
        advance(1)
        expect(holder).toMatchObject({ maxHealth: 160, health: 80, attackDamage: 190, abilityPower: 160 })
        expect(holder.attackSpeed).toBeCloseTo(1.2)
        expect(holder.critChance).toBeCloseTo(0.4)
        advance(60_000)
        expect(holder.attackDamage).toBe(190)
        expect(holder.scale).toBeCloseTo(scale * ASCENSION_SCALE)
        expect(MagicCircleFx).toHaveBeenCalledTimes(1)
    })

    it.each([1, 2])("preserves deadlines and spent charges across refreshes with %i copies", (copies) => {
        const { holder, start, advance, end, events } = setup(copies)
        start()
        const initial = holder.attackDamage
        const scale = holder.scale
        const listeners = events.listenerCount("update")
        advance(15_000)
        for (let i = 0; i < 3; i++) holder.refreshStats()
        expect(events.listenerCount("update")).toBe(listeners)
        advance(5_000)
        expect(MagicCircleFx).toHaveBeenCalledTimes(copies)
        expect(events.listenerCount("update")).toBe(listeners - copies)
        const ascended = holder.attackDamage
        expect(ascended).toBeCloseTo(100 + 3 * (initial - 100))
        for (let i = 0; i < 3; i++) holder.refreshStats()
        advance(30_000)
        expect(holder.attackDamage).toBeCloseTo(ascended)
        expect(holder.scale).toBeCloseTo(scale * ASCENSION_SCALE ** copies)
        expect(MagicCircleFx).toHaveBeenCalledTimes(copies)
        end()
        expect(holder.scale).toBe(scale)
        expect(holder.attackDamage).toBe(initial)
        start()
        advance(20_000)
        expect(MagicCircleFx).toHaveBeenCalledTimes(2 * copies)
    })

    it("cancels an early end and respects the next battle's clock, including speed and paused frames", () => {
        const { start, advance, end, scene, holder } = setup()
        start()
        advance(18_000)
        end()
        advance(25_000)
        start()
        scene.combatClock.setSpeed(2)
        advance(9_999)
        advance(0)
        expect(MagicCircleFx).not.toHaveBeenCalled()
        advance(1)
        expect(holder.health).toBe(160)
        expect(MagicCircleFx).toHaveBeenCalledTimes(1)
    })

    it("disarms on death", () => {
        const { holder, enemy, start, advance } = setup()
        start()
        holder.takeDamage(holder.health + holder.shield + 1, enemy, "true")
        advance(20_000)
        expect(holder.health).toBeLessThanOrEqual(0)
        expect(MagicCircleFx).not.toHaveBeenCalled()
    })

    it("removes only the discarded copy's listeners", () => {
        const { holder, items, events, start, advance } = setup(2)
        start()
        const count = events.listenerCount("update")
        const states = events.listenerCount("gamestate")
        items[0].removeFrom(holder)
        expect(events.listenerCount("update")).toBe(count - 1)
        expect(events.listenerCount("gamestate")).toBe(states - 1)
        advance(20_000)
        expect(MagicCircleFx).toHaveBeenCalledTimes(1)
        expect(events.listenerCount("update")).toBe(count - 2)
        expect(events.listenerCount("gamestate")).toBe(states - 2)
    })
})
