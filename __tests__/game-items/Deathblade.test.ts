import { EventEmitter } from "node:events"
import { describe, expect, it, vi } from "vitest"

vi.mock("phaser", async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    ;(globalThis as Record<string, unknown>).Phaser = runtime
    return new Proxy({ __esModule: true }, {
        get: (target, key) => (key === "default" ? runtime : key in target ? Reflect.get(target, key) : runtime[key]),
        has: () => true,
    })
})
vi.mock("../../src/game/fx/MagicCircleFx", () => ({ MagicCircleFx: vi.fn() }))

import { Game } from "../../src/game/scenes/Game"
import { Archer } from "../../src/game/creature/classes/Archer"
import { Chichi } from "../../src/game/creature/classes/Chichi"
import { Helyna } from "../../src/game/creature/classes/Helyna"
import { calculateHelynaBearAttackDamage, HELYNA_BEAR_ATTACK_DAMAGE_AP_RATIO, HELYNA_CAT_ATTACK_DAMAGE_AP_RATIO } from "../../src/game/creature/classes/HelynaForms"
import { LAHERCE_VOLLEY_DAMAGE_RATIO } from "../../src/game/creature/classes/LaherceVolley"
import { Reno } from "../../src/game/creature/classes/Reno"
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import { CombatClock } from "../../src/game/systems/CombatClock"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { DEATHBLADE_BASE_AD_PERCENT, DEATHBLADE_TOTAL_AD_PERCENT } from "../../src/game/systems/Items/completed/Deathblade"
import { ASCENSION_DELAY_MS, ASCENSION_MULTIPLIER } from "../../src/game/systems/Items/TalismanOfAscensionRules"
import { FeralTrait } from "../../src/game/systems/Traits/FeralTrait"
import { createCombatArena } from "../support/combatArena"

void Game
const blade = "deathblade"
const flat = "hextechgunblade"
const relative = "trinityforce"

function setup<T extends Archer | Chichi | Helyna | Reno>(Hero: new (scene: Game, id: string) => T, ...keys: string[]) {
    const arena = createCombatArena({ state: "idle" })
    const { scene } = arena
    Object.assign(scene, { events: new EventEmitter(), combatClock: new CombatClock() })
    const holder = arena.addPlayer(new Hero(scene, "holder"))
    const enemy = arena.addEnemy(new Skeleton(scene), 200, 0)
    holder.baseAttackDamage = 100
    const items = keys.map((key) => ItemRegistry.create(key, scene))
    for (const item of items) holder.equipItem(item, true)
    holder.refreshStats()
    return { ...arena, holder, enemy, items }
}

describe("Death Blade", () => {
    it("crafts from two swords and describes both contributions", () => {
        expect(ItemRegistry.combinationResultFor("sword", "sword")).toBe(blade)
        const { holder, items } = setup(Archer, blade)
        expect(items[0].descriptionLines).toEqual([
            `+${DEATHBLADE_BASE_AD_PERCENT}% base AD`,
            `Increases total AD by ${DEATHBLADE_TOTAL_AD_PERCENT}%, including all bonus AD.`,
        ])
        expect(holder.attackDamage).toBeCloseTo((100 + DEATHBLADE_BASE_AD_PERCENT) * (1 + DEATHBLADE_TOTAL_AD_PERCENT / 100))
    })

    it.each([
        { keys: [], ad: 100 }, { keys: [blade], ad: 195 },
        { keys: [blade, flat], ad: 221 }, { keys: [flat, blade], ad: 221 },
        { keys: [blade, blade], ad: 320 }, { keys: [blade, blade, blade], ad: 475 },
        { keys: [flat, blade, blade], ad: 352 }, { keys: [blade, flat, blade], ad: 352 }, { keys: [blade, blade, flat], ad: 352 },
    ])("rebuilds $keys to $ad AD without compounding", ({ keys, ad }) => {
        const { holder, items } = setup(Archer, ...keys)
        for (let i = 0; i < 3; i++) {
            expect(holder.attackDamage).toBeCloseTo(ad)
            for (const item of items) if (item.key === blade) item.reapply(holder)
            expect(holder.attackDamage).toBeCloseTo(ad)
            holder.refreshStats()
        }
    })

    it("applies relative AD after flat equipment in every slot order", () => {
        const factor = setup(Archer, relative).holder.attackDamage / 100
        for (const keys of [[blade, relative], [relative, blade]]) {
            expect(setup(Archer, ...keys).holder.attackDamage).toBeCloseTo(195 * factor)
            for (let slot = 0; slot <= keys.length; slot++) {
                const order = [...keys]
                order.splice(slot, 0, flat)
                expect(setup(Archer, ...order).holder.attackDamage).toBeCloseTo(221 * factor)
            }
        }
    })

    it("composes Death Blade and Rabadon independently before and after a rebuild", () => {
        const talisman = "talismanofascension"
        const rabadon = "rabadon"
        const ad = setup(Archer, blade, talisman).holder.attackDamage
        const ap = setup(Archer, rabadon, talisman).holder.abilityPower
        for (const order of [[blade, rabadon, talisman], [talisman, rabadon, blade]]) {
            const { holder } = setup(Archer, ...order)
            expect(holder.attackDamage).toBeCloseTo(ad)
            expect(holder.abilityPower).toBeCloseTo(ap)
            holder.refreshStats()
            expect(holder.attackDamage).toBeCloseTo(ad)
            expect(holder.abilityPower).toBeCloseTo(ap)
        }
    })

    it("tracks gains and expirations immediately and resets between battles", () => {
        const { scene, holder } = setup(Archer, blade)
        expect(scene.startRound()).toBe(true)
        for (const [delta, expected] of [[20, 221], [10, 234], [-20, 208], [-10, 195]]) {
            holder.addStatValue("attackDamage", delta)
            expect(holder.attackDamage).toBeCloseTo(expected)
        }
        holder.addStatPercent("attackDamage", 10)
        expect(holder.attackDamage).toBeCloseTo(195 * 1.1)
        scene.roundFlow.requestEnd()
        scene.roundFlow.reset()
        holder.team.reset()
        expect(scene.startRound()).toBe(true)
        expect(holder.attackDamage).toBe(195)
    })

    it("amplifies each Kraken stack once and releases only the blade", () => {
        const control = setup(Archer, "krakenslayer")
        const { holder, enemy, items, scene } = setup(Archer, "krakenslayer", blade)
        for (const game of [scene, control.scene]) game.startRound()
        for (let i = 0; i < 3; i++) {
            const previous = holder.attackDamage
            holder.emit("afterAttack", enemy)
            control.holder.emit("afterAttack", control.enemy)
            expect(holder.attackDamage).toBeGreaterThan(previous)
            expect(holder.attackDamage).toBeCloseTo((control.holder.attackDamage + 50) * 1.3)
        }
        items[1].removeFrom(holder)
        expect(holder.attackDamage).toBeCloseTo(control.holder.attackDamage)
    })

    it("amplifies Titan's stacks once on hit and rebuild, then removes only Titan's bonus", () => {
        const { holder, scene, enemy, items } = setup(Archer, blade, "titanresolve")
        const control = setup(Archer, "titanresolve")
        expect(scene.startRound()).toBe(true)
        expect(control.scene.startRound()).toBe(true)
        for (let i = 0; i < 3; i++) {
            holder.takeDamage(1, enemy, "normal")
            control.holder.takeDamage(1, control.enemy, "normal")
            const gain = control.holder.attackDamage - control.holder.baseAttackDamage
            expect(gain).toBeGreaterThan(0)
            expect(holder.attackDamage).toBeCloseTo(195 + gain * 1.3)
            holder.refreshStats()
            expect(holder.attackDamage).toBeCloseTo(195 + gain * 1.3)
        }
        holder.detachItem(items[1])
        expect(holder.attackDamage).toBeCloseTo(195)
        holder.takeDamage(1, enemy, "normal")
        expect(holder.attackDamage).toBeCloseTo(195)
    })

    it("amplifies Feral's threatened bonus only until healed", () => {
        const { holder, scene } = setup(Archer, blade)
        scene.startRound()
        const feral = new FeralTrait([holder.name])
        feral.activeStage = feral.maxStage
        feral.applyModifier(holder)
        const healthy = holder.attackDamage
        holder.health = 1
        holder.emit("damage-taken", 1)
        expect(holder.attackDamage).toBeCloseTo(healthy + (healthy - 195))
        expect(holder.attackDamage).toBeGreaterThan(healthy)
        holder.health = holder.maxHealth
        holder.emit("healed")
        expect(holder.attackDamage).toBeCloseTo(healthy)
        feral.removeFrom(holder)
    })

    it.each([true, false])("restores the Talisman's own ascended contribution after refresh (blade first: %s)", (first) => {
        const keys = first ? [blade, relative, "talismanofascension"] : ["talismanofascension", relative, blade]
        const { holder, scene } = setup(Archer, ...keys)
        const baseline = setup(Archer, blade, relative).holder.attackDamage
        scene.startRound()
        const initialGain = holder.attackDamage - baseline
        expect(initialGain).toBeGreaterThan(0)
        scene.combatClock.advance(ASCENSION_DELAY_MS)
        scene.events.emit("update", ASCENSION_DELAY_MS, ASCENSION_DELAY_MS)
        const expected = baseline + initialGain * ASCENSION_MULTIPLIER
        expect(holder.attackDamage).toBeCloseTo(expected)
        holder.refreshStats()
        expect(holder.attackDamage).toBeCloseTo(expected)
    })

    it("feeds the effective value to basic attacks, abilities and the live sheet", () => {
        const { holder, enemy, resolveProjectiles, scene } = setup(Archer, blade)
        scene.startRound()
        holder.target = enemy
        vi.spyOn(enemy, "takeDamage").mockImplementation(() => 0)
        const roll = vi.spyOn(holder, "calculateDamage")
        holder.onAttackLand("normal", enemy)
        expect(roll).toHaveBeenCalledWith(195)
        expect(holder.abilitySheet().attackDamage).toBe(195)
        roll.mockClear()
        holder.castAbility()
        resolveProjectiles()
        expect(roll).toHaveBeenCalledWith(195 * LAHERCE_VOLLEY_DAMAGE_RATIO)
    })

    it("amplifies monster AD and copies the final value once to an unequipped clone", () => {
        const { holder, scene, enemy } = setup(Chichi, blade)
        enemy.equipItem(ItemRegistry.create(blade, scene), true)
        enemy.refreshStats()
        expect(enemy.attackDamage).toBeCloseTo(enemy.baseAttackDamage * 1.95)
        const clone = holder.makeClone()
        expect(clone.attackDamage).toBe(195)
        clone.addStatValue("attackDamage", 10)
        expect(clone.attackDamage).toBe(205)
    })

    it.each(["front", "middle"] as const)("shows the actual AD gain of Helyna's %s form with and without amplification", (placement) => {
        const ratio = placement === "front" ? HELYNA_BEAR_ATTACK_DAMAGE_AP_RATIO : HELYNA_CAT_ATTACK_DAMAGE_AP_RATIO
        for (const [keys, factor] of [[[], ""], [[blade], " × 1.3"], [[blade, blade], " × 1.6"]] as const) {
            const { holder, scene } = setup(Helyna, ...keys)
            holder.baseAbilityPower = 100
            vi.spyOn(holder, "getPlacement").mockReturnValue(placement)
            expect(scene.startRound()).toBe(true)
            const before = holder.attackDamage
            const description = holder.getAbilityDescription()
            holder.castAbility()
            const gain = holder.attackDamage - before
            expect(gain).toBeGreaterThan(0)
            expect(description).toContain(`[error.main:${gain}] [info.main:(${ratio * 100}% AP${factor})] attack`)
        }
    })

    it("keeps Reno's conversion and Helyna's human snapshot unamplified", () => {
        const { holder: reno } = setup(Reno, blade)
        reno.attackSpeed = reno.baseAttackSpeed * 1.5
        for (let i = 0; i < 3; i++) {
            reno.scaleAdFromAs()
            expect(reno.attackDamage).toBeCloseTo(195 * 1.5)
        }
        const { holder, scene } = setup(Helyna, blade)
        vi.spyOn(holder, "getPlacement").mockReturnValue("front")
        scene.startRound()
        holder.castAbility()
        expect(holder.attackDamage).toBeCloseTo(calculateHelynaBearAttackDamage(150, holder.abilityPower) * 1.3)
        scene.events.emit("gamestate", "idle")
        expect(holder.attackDamage).toBe(195)
    })
})
