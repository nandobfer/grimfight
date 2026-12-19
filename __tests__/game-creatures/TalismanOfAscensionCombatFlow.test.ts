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
import { Helyna } from "../../src/game/creature/classes/Helyna"
import { FeralTrait, FERAL_THREATENED_SCALE_MULTIPLIER } from "../../src/game/systems/Traits/FeralTrait"
import { HELYNA_TRANSFORMATION_DURATION_MS } from "../../src/game/creature/classes/HelynaForms"
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import { CombatClock } from "../../src/game/systems/CombatClock"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { ASCENSION_DELAY_MS, ASCENSION_SCALE, ascensionBonus, initialBonus } from "../../src/game/systems/Items/TalismanOfAscensionRules"
import { createCombatArena } from "../support/combatArena"

void Game
const key = "talismanofascension"
beforeEach(() => vi.clearAllMocks())

function setup(copies = 1, Hero: typeof Barbarian | typeof Helyna = Barbarian) {
    const arena = createCombatArena({ state: "idle" })
    const { scene } = arena
    const events = new EventEmitter()
    Object.assign(scene, { events, combatClock: new CombatClock() })
    const holder = arena.addPlayer(new Hero(scene, "talisman-holder"), 0, 0)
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
    const reset = () => {
        scene.roundFlow.reset()
        holder.team.reset()
    }
    return { arena, scene, holder, enemy, items, events, advance, start, reset }
}

describe("Talisman Of Ascension in combat", () => {
    it("keeps Lich Bane out of the ascension gain with Rabadon in either equipment order", () => {
        const checkOrder = (artifacts: string[]) => {
            const { holder, scene, advance, start } = setup(0)
            for (const name of [...artifacts, "rabadon"]) holder.equipItem(ItemRegistry.create(name, scene), true)
            holder.refreshStats()
            start()
            const before = holder.abilityPower
            const expected = before + ascensionBonus(initialBonus(150)) * 1.3
            advance(ASCENSION_DELAY_MS)
            expect(holder.abilityPower).toBeCloseTo(expected)
            holder.refreshStats()
            expect(holder.abilityPower).toBeCloseTo(expected)
            return before
        }
        const withoutLichBane = checkOrder([key])
        const lichBaneFirst = checkOrder(["lichbane", key])
        const talismanFirst = checkOrder([key, "lichbane"])
        expect(lichBaneFirst).toBeGreaterThan(withoutLichBane)
        expect(talismanFirst).toBeGreaterThan(withoutLichBane)
        expect(lichBaneFirst).toBeCloseTo(talismanFirst)
    })

    it.each([true, false])("amplifies only the Talisman's own ascension gain once (hat first: %s)", (first) => {
        const { holder, scene, advance, start } = setup(0)
        for (const name of first ? ["rabadon", key] : [key, "rabadon"]) holder.equipItem(ItemRegistry.create(name, scene), true)
        holder.refreshStats()
        start()
        const bonus = initialBonus(150)
        expect(holder.abilityPower).toBeCloseTo((150 + bonus) * 1.3)
        advance(ASCENSION_DELAY_MS)
        const ascended = (150 + bonus + ascensionBonus(bonus)) * 1.3
        expect(holder.abilityPower).toBeCloseTo(ascended)
        holder.refreshStats()
        expect(holder.abilityPower).toBeCloseTo(ascended)
    })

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
        const { holder, start, advance, scene, reset, events } = setup(copies)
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
        scene.roundFlow.requestEnd()
        reset()
        expect(holder.scale).toBe(scale)
        expect(holder.attackDamage).toBe(initial)
        start()
        advance(20_000)
        expect(MagicCircleFx).toHaveBeenCalledTimes(2 * copies)
    })

    it("cancels an early end and respects the next battle's clock, including speed and paused frames", () => {
        const { start, advance, reset, scene, holder, events } = setup()
        const idleListeners = events.listenerCount("update")
        start()
        advance(18_000)
        expect(events.listenerCount("update")).toBe(idleListeners + 1)
        scene.roundFlow.requestEnd()
        expect(scene.state).toBe("idle")
        expect(events.listenerCount("update")).toBe(idleListeners)
        reset()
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

    it.each([true, false])("checks survival at the original deadline (revived: %s)", (revived) => {
        const { holder, enemy, start, advance, arena, scene } = setup()
        arena.addPlayer(new Barbarian(scene, "survivor"), 100, 0)
        start()
        advance(15_000)
        holder.takeDamage(holder.health + holder.shield + 1, enemy, "true")
        expect(holder.active).toBe(false)
        expect(scene.state).toBe("fighting")
        advance(1_000)
        if (revived) holder.revive()
        advance(3_999)
        expect(MagicCircleFx).not.toHaveBeenCalled()
        advance(1)
        expect(holder.attackDamage).toBe(revived ? 160 : 120)
        expect(holder.active).toBe(revived)
        expect(MagicCircleFx).toHaveBeenCalledTimes(revived ? 1 : 0)
    })

    it.each([true, false])("keeps Helyna's ascension on returning to human (ascended as bear: %s)", (asBear) => {
        const { holder, start, advance, scene } = setup(1, Helyna)
        if (!(holder instanceof Helyna)) throw new Error("Expected Helyna")
        vi.spyOn(holder, "getPlacement").mockReturnValue("front")
        start()
        const scale = holder.scale
        advance(asBear ? 19_999 : 20_000)
        const timers = vi.spyOn(scene.time, "delayedCall")
        holder.castAbility()
        expect(holder.druidForm).toBe("bear")
        holder.health = holder.maxHealth / 2
        advance(1)
        expect(holder.health / holder.maxHealth).toBeCloseTo(0.5)
        expect(MagicCircleFx).toHaveBeenCalledTimes(1)
        // Fire only the form timer, isolating the return from healing ticks and enemy attacks.
        const timer = timers.mock.calls.find(([delay]) => delay === HELYNA_TRANSFORMATION_DURATION_MS)
        if (!timer) throw new Error("Missing transformation timer")
        timer[1]()
        expect(holder.druidForm).toBe("human")
        expect(holder).toMatchObject({ maxHealth: 160, health: 80, attackDamage: 160, abilityPower: 160 })
        expect(holder.attackSpeed).toBeCloseTo(1.2)
        expect(holder.critChance).toBeCloseTo(0.4)
        expect(holder.scale).toBeCloseTo(scale * ASCENSION_SCALE)
        expect(MagicCircleFx).toHaveBeenCalledTimes(1)
    })

    it.each([true, false])("preserves growth when Feral ends in bear form: %s", (asBear) => {
        const { holder, start, advance, scene } = setup(1, Helyna)
        if (!(holder instanceof Helyna)) throw new Error("Expected Helyna")
        vi.spyOn(holder, "getPlacement").mockReturnValue("front")
        start()
        const initial = holder.scale
        const trait = new FeralTrait([holder.name])
        trait.activeStage = trait.maxStage
        holder.health = 1
        trait.applyModifier(holder)
        expect(holder.scale).toBeCloseTo(initial * FERAL_THREATENED_SCALE_MULTIPLIER)
        const timers = vi.spyOn(scene.time, "delayedCall")
        // Isolate the form change: a full Regrowth otherwise ends the threat immediately.
        holder.health = 1
        holder.castAbility(0)
        // Arcade geometry contract from the unmodified bear transformation.
        const transformed = initial * 1.5
        expect(holder.druidForm).toBe("bear")
        expect(holder.scale).toBeCloseTo(transformed)
        advance(ASCENSION_DELAY_MS)
        if (asBear) {
            holder.health = holder.maxHealth
            holder.emit("healed", holder.maxHealth)
            expect(holder.scale).toBeCloseTo(transformed * ASCENSION_SCALE)
        }
        timers.mock.calls.find(([delay]) => delay === HELYNA_TRANSFORMATION_DURATION_MS)![1]()
        expect(holder.druidForm).toBe("human")
        expect(holder.scale).toBeCloseTo(initial * ASCENSION_SCALE)
        trait.removeFrom(holder)
        expect(holder.scale).toBeCloseTo(initial * ASCENSION_SCALE)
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
