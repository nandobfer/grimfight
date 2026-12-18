import { describe, expect, it, vi } from "vitest"

vi.mock("phaser", async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    vi.stubGlobal("Phaser", runtime)
    return new Proxy({ __esModule: true }, {
        get: (target, key) => (key === "default" ? runtime : key in target ? Reflect.get(target, key) : runtime[key]),
        has: () => true,
    })
})

import { Game } from "../../src/game/scenes/Game"
import { Archer } from "../../src/game/creature/classes/Archer"
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { createCombatArena } from "../support/combatArena"
import { permissive } from "../support/phaserRuntimeStub"

// Supply only the drawing primitives. DamageNumbers creates and styles the actual entries.
function recordFeedback(scene: Game) {
    function layer() {
        return Object.assign(new Phaser.Physics.Arcade.Sprite(scene, 0, 0, ""), {
            text: "", tint: 0,
            setOrigin() { return this },
            setShadow() { return this },
            setBlendMode() { return this },
            setText(text: string) { this.text = text; return this },
            setTint(tint: number) { this.tint = tint; return this },
        })
    }
    const container = vi.fn((x: number, y: number, list: ReturnType<typeof layer>[]) =>
        Object.assign(new Phaser.Physics.Arcade.Sprite(scene, x, y, ""), { list })
    )
    const onHitFx = vi.fn(Game.prototype.onHitFx.bind(scene))
    Object.assign(scene, { add: permissive({ text: layer, container }), onHitFx })
    return { container, onHitFx }
}

function setup(baseAttackDamage = 80) {
    const arena = createCombatArena({ state: "idle" })
    const { scene } = arena
    Object.assign(scene, { saveProgress: vi.fn() })
    const holder = arena.addPlayer(new Archer(scene, "archer"))
    holder.baseAttackDamage = baseAttackDamage
    holder.baseCritChance = 15
    holder.baseCritDamageMultiplier = 1.5
    holder.refreshStats()
    const item = ItemRegistry.create("goldcollector", scene)
    scene.availableItems.add(item)
    holder.requestEquip(item)

    function hit(damage: number, armor = 0, shield = 0, x = 120) {
        scene.state = "fighting"
        const victim = arena.addEnemy(new Skeleton(scene), x, 90)
        victim.maxHealth = victim.health = 1000
        victim.armor = armor
        victim.shield = shield
        const hits = vi.spyOn(victim, "takeDamage")
        victim.takeDamage(damage, holder, "normal")
        return { victim, hits }
    }
    return { holder, item, hit, scene }
}

describe("Gold Collector", () => {
    it.each([[80, 110], [200, 230]])("adds flat AD to %i and applies the additive crit bonuses", (base, expected) => {
        const { holder } = setup(base)
        expect(holder.attackDamage).toBe(expected)
        expect(holder.critChance).toBe(45)
        expect(holder.critDamageMultiplier).toBeCloseTo(1.8)
        holder.minDamageMultiplier = holder.maxDamageMultiplier = 1
        expect(holder.calculateDamage(holder.attackDamage, true).value).toBeCloseTo(expected * 1.8)
    })

    it("executes successive enemies at and below the threshold once each", () => {
        const { holder, hit, scene } = setup()
        const { container, onHitFx } = recordFeedback(scene)
        for (const remaining of [100, 50]) {
            const x = 120 + remaining
            const before = container.mock.results.length
            onHitFx.mockClear()
            const { victim, hits } = hit(1000 - remaining, 0, 0, x)
            expect(hits).toHaveBeenCalledTimes(2)
            expect(hits).toHaveBeenLastCalledWith(remaining, holder, "true", false, false, "Gold Collector")
            expect(victim.health).toBe(0)
            expect(onHitFx).toHaveBeenCalledTimes(2)
            expect(onHitFx).toHaveBeenLastCalledWith("true", x, 90, victim)
            const entries = container.mock.results.slice(before).map(result => result.value)
            expect(entries).toHaveLength(2)
            const execution = entries[1]
            expect(execution).not.toBe(entries[0])
            expect(execution).toMatchObject({ visible: true, alpha: 1, x, y: 90 - 18 })
            expect(execution.scale).toBeGreaterThan(0)
            expect(execution.list).toHaveLength(2)
            for (const layer of execution.list) {
                expect(layer).toMatchObject({ visible: true, text: String(remaining), x: 0, y: 0 })
                expect(layer.alpha).toBeGreaterThan(0)
                expect(layer.scale).toBeGreaterThan(0)
            }
            expect(execution.list[1].tint).toBe(0xce93d8)
        }
    })

    it.each([[1156, 11, 128.84], [9000, 80, 900], [20000, 93, 500]])("executes at the threshold after %i damage with armor and shield", (damage, armor, shield) => {
        const { hit } = setup()
        const { victim, hits } = hit(damage, armor, shield)
        expect(victim.shield).toBe(0)
        expect(hits).toHaveBeenCalledTimes(2)
        expect(hits.mock.calls[1][0]).toBeCloseTo(100)
        expect(hits.mock.calls[1][2]).toBe("true")
        expect(victim.health).toBe(0)
    })

    it.each([
        [899.9999999999999, 0, 0],
        [8999.99999999999, 80, 900],
        [1799.9999999999998, 50, 0],
    ])("does not execute when %f damage falls short against %i armor", (damage, armor, shield) => {
        const { victim, hits } = setup().hit(damage, armor, shield)
        expect(hits).toHaveBeenCalledTimes(1)
        expect(victim.health).toBeGreaterThan(100)
    })

    it.each([[899, 0, 101], [1000, 20, 200], [1000, 0, 0]])(
        "does not execute after %i damage against %i armor leaves %i HP",
        (damage, armor, remaining) => {
            const { victim, hits } = setup().hit(damage, armor)
            expect(hits).toHaveBeenCalledTimes(1)
            expect(victim.health).toBe(remaining)
        }
    )

    it.each([
        { damage: 10000, executes: true },
        { damage: 9999.999999999998, executes: false },
    ])("with Giantslayer, $damage damage executes: $executes", ({ damage, executes }) => {
        const { holder, scene, hit } = setup()
        const giantslayer = ItemRegistry.create("giantslayer", scene)
        scene.availableItems.add(giantslayer)
        holder.requestEquip(giantslayer)
        expect(holder.armorPenetration).toBe(0.3)

        const { victim, hits } = hit(damage, 121, 630)
        expect(victim.shield).toBe(0)
        expect(hits).toHaveBeenCalledTimes(executes ? 2 : 1)
        if (executes) {
            expect(hits).toHaveBeenLastCalledWith(expect.closeTo(100), holder, "true", false, false, "Gold Collector")
            expect(victim.health).toBe(0)
        } else {
            expect(victim.health).toBeCloseTo(100)
            expect(victim.active).toBe(true)
        }
    })

    it("removes and reapplies the same copy without stacking stats or executions", () => {
        const { holder, item, hit } = setup()
        for (let cycle = 0; cycle < 3; cycle++) {
            holder.requestUnequip(item)
            expect(holder).toMatchObject({ attackDamage: 80, critChance: 15, critDamageMultiplier: 1.5 })
            holder.requestEquip(item)
            holder.refreshStats()
            holder.refreshStats()
            expect(holder).toMatchObject({ attackDamage: 110, critChance: 45, critDamageMultiplier: 1.8 })
        }
        const { victim, hits } = hit(900)
        expect(hits).toHaveBeenCalledTimes(2)
        expect(victim.health).toBe(0)
    })

    it("no longer executes after unequipping", () => {
        const { holder, item, hit } = setup()
        holder.requestUnequip(item)
        expect(hit(900).victim.health).toBe(100)
    })

    it("describes flat AD, both crit bonuses and the inclusive true damage execution", () => {
        expect(ItemRegistry.describe("goldcollector").descriptionLines).toEqual([
            "+30 AD", "+30% crit chance", "+0.30x crit damage multiplier",
            expect.stringMatching(/10% health or less.*true damage/i),
        ])
    })
})
