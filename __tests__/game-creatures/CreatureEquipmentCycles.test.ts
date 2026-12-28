import { describe, expect, it, vi } from "vitest"

// Real Character (Archer), Monster (Skeleton), items, item registry and backpack under the
// permissive Phaser runtime stub.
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
import type { Creature } from "../../src/game/creature/Creature"
import { Archer } from "../../src/game/creature/classes/Archer"
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { materialCue } from "../../src/game/systems/Audio/ItemSoundMaterial"
import { AdventureHealthPotion } from "../../src/game/systems/Adventure/Economy/AdventureHealthPotion"
import type { Item } from "../../src/game/systems/Items/Item"
import { EventBus } from "../../src/game/tools/EventBus"
import { createCombatArena, type CombatArena } from "../support/combatArena"

void Game

const STATS = ["attackDamage", "abilityPower", "maxHealth", "armor", "critChance", "attackSpeed", "maxMana", "lifesteal", "manaOnHit", "speed"] as const

function stats(creature: Creature) {
    return Object.fromEntries(STATS.map((stat) => [stat, creature[stat]]))
}

function idleArena() {
    const arena = createCombatArena({ state: "idle" })
    Object.assign(arena.scene, { saveProgress: vi.fn() })
    return arena
}

function character(arena: CombatArena) {
    return arena.addPlayer(new Archer(arena.scene, `archer-${Math.random()}`))
}

function bagItem(arena: CombatArena, key: string): Item {
    const item = ItemRegistry.create(key, arena.scene)
    arena.scene.availableItems.add(item)
    return item
}

function holders(arena: CombatArena, item: Item, creatures: Creature[]) {
    const places = creatures.filter((creature) => creature.items.has(item)).length
    return places + (arena.scene.availableItems.has(item) ? 1 : 0)
}

it("todos os itens e a poção têm material para manipulação", () => {
    expect([...ItemRegistry.entries(), AdventureHealthPotion.key].filter(key => !materialCue("land",key))).toEqual([])
})

it("só sonoriza solicitações resolvidas, inclusive transferência, receita, origem e luvas", () => {
    const arena = idleArena(), u = character(arena), ally = character(arena)
    const commerce = {report:vi.fn(), touch:vi.fn()}
    Object.assign(arena.scene,{audioDirector:{commerce}})
    const item = bagItem(arena,"sword")
    u.equipItem(item)
    u.refreshStats()
    expect(commerce.report).not.toHaveBeenCalled()
    u.requestEquip(item)
    ally.requestEquip(item)
    const result = ally.requestEquip(bagItem(arena,"bow"))!
    ally.requestUnequip(result)
    ally.requestEquip(bagItem(arena,"thiefsgloves"))
    ally.requestEquip(result)
    expect(commerce.report.mock.calls.map(([key])=>key)).toEqual(["cancelled","equip","combine","remove","equip","refused"])
    expect(commerce.touch).toHaveBeenCalledTimes(4)
})

describe("equip, unequip and recalculate without accumulating bonuses", () => {
    it("stacks Giantslayer stats but keeps penetration only while at least one copy is equipped", () => {
        const arena = idleArena()
        const unit = character(arena)
        const ally = character(arena)
        const base = stats(unit)
        const first = bagItem(arena, "giantslayer")
        const second = bagItem(arena, "giantslayer")
        const checkCopies = (copies: number) => {
            expect(unit.armor).toBe(base.armor + 5 * copies)
            expect(unit.attackSpeed).toBeCloseTo(base.attackSpeed + unit.baseAttackSpeed * 0.1 * copies)
            expect(unit.attackDamage).toBe(base.attackDamage)
            expect(unit.armorPenetration).toBe(copies ? 0.3 : 0)
        }

        unit.requestEquip(first)
        checkCopies(1)
        unit.requestEquip(second)
        checkCopies(2)
        unit.refreshStats()
        unit.refreshStats()
        checkCopies(2)
        unit.requestUnequip(first)
        checkCopies(1)
        ally.requestEquip(second)
        checkCopies(0)
        expect(ally.armorPenetration).toBe(0.3)
        ally.requestUnequip(second)
        expect(ally.armorPenetration).toBe(0)
    })

    it("previews and equips Giantslayer when the other component is already equipped", () => {
        const arena = idleArena()
        const unit = character(arena)
        unit.requestEquip(bagItem(arena, "cloak"))
        const bow = bagItem(arena, "bow")
        expect(unit.getMergeResult(bow)?.result.key).toBe("giantslayer")
        expect(unit.requestEquip(bow)?.key).toBe("giantslayer")
        expect(unit.armorPenetration).toBe(0.3)
        expect(arena.scene.inventory.serialize()).toEqual([])
    })

    it.each(["sword", "warmog", "rabadon"])("%s: repeated cycles keep the same stats, scopes and listeners", (key) => {
        const arena = idleArena()
        const unit = character(arena)
        const base = stats(unit)
        const baseScopes = unit.resourceScopes.size
        const baseMoves = unit.listenerCount("move")
        const item = bagItem(arena, key)

        expect(unit.requestEquip(item)).toBe(item)
        const equipped = stats(unit)
        const equippedScopes = unit.resourceScopes.size
        const equippedMoves = unit.listenerCount("move")
        expect(equipped).not.toEqual(base)

        for (let cycle = 0; cycle < 5; cycle++) {
            unit.refreshStats()
            unit.refreshStats()
            expect(stats(unit)).toEqual(equipped)
            expect(unit.resourceScopes.size).toBe(equippedScopes)
            expect(unit.listenerCount("move")).toBe(equippedMoves)

            expect(unit.requestUnequip(item)).toBe(true)
            expect(stats(unit)).toEqual(base)
            expect(unit.resourceScopes.size).toBe(baseScopes)
            expect(unit.listenerCount("move")).toBe(baseMoves)
            expect(holders(arena, item, [unit])).toBe(1)

            expect(unit.requestEquip(item)).toBe(item)
            expect(stats(unit)).toEqual(equipped)
        }
    })

    it("monster items are applied once and discarded when unequipped", () => {
        const arena = idleArena()
        const skeleton = arena.addEnemy(new Skeleton(arena.scene))
        const base = stats(skeleton)
        const item = ItemRegistry.create("sword", arena.scene)

        skeleton.equipItem(item)
        const equipped = stats(skeleton)
        expect(equipped).not.toEqual(base)
        skeleton.refreshStats()
        skeleton.refreshStats()
        expect(stats(skeleton)).toEqual(equipped)

        skeleton.unequipItem(item)
        expect(stats(skeleton)).toEqual(base)
        expect(arena.scene.availableItems.has(item)).toBe(false)
    })
})

describe("refresh pass", () => {
    it("a refresh requested during a refresh is ignored, and a failing layer still ends the pass", () => {
        const arena = idleArena()
        const unit = character(arena)
        const resets = vi.spyOn(unit, "calculateStats")
        const applyItems = unit.applyItems.bind(unit)
        unit.applyItems = () => {
            applyItems()
            unit.refreshStats()
        }

        unit.refreshStats()
        expect(resets).toHaveBeenCalledTimes(1)
        expect(unit.isRefreshing).toBe(false)

        unit.applyItems = () => {
            throw new Error("layer failed")
        }
        expect(() => unit.refreshStats()).toThrow("layer failed")
        expect(unit.isRefreshing).toBe(false)
        unit.applyItems = applyItems
        unit.refreshStats()
        expect(resets).toHaveBeenCalledTimes(3)
    })
})

describe("armed attack bonuses", () => {
    it("bonuses from two sources fire together once; removing one source keeps the other", () => {
        const arena = createCombatArena()
        const attacker = arena.addPlayer(new Archer(arena.scene, "bonus-archer"), 0, 0)
        const victim = arena.addEnemy(new Skeleton(arena.scene), 10, 0)
        const first = vi.fn(() => 1)
        const second = vi.fn(() => 2)

        attacker.pendingAttackBonuses.set("first", first)
        attacker.pendingAttackBonuses.set("second", second)
        attacker.pendingAttackBonuses.delete("first")
        attacker.onAttackLand("normal", victim, 10)

        expect(first).not.toHaveBeenCalled()
        expect(second).toHaveBeenCalledTimes(1)
        expect(second).toHaveBeenCalledWith(victim)
        expect(attacker.pendingAttackBonuses.size).toBe(0)

        attacker.pendingAttackBonuses.set("first", first)
        attacker.pendingAttackBonuses.set("second", second)
        attacker.onAttackLand("normal", victim, 10)
        attacker.onAttackLand("normal", victim, 10)
        expect(first).toHaveBeenCalledTimes(1)
        expect(second).toHaveBeenCalledTimes(2)
    })
})

describe("combinations, refusals and preparation phase", () => {
    it("two components combine into a single item; neither component reaches the backpack", () => {
        const arena = idleArena()
        const unit = character(arena)
        const first = bagItem(arena, "sword")
        const second = bagItem(arena, "sword")
        const deposits = vi.fn()
        EventBus.on("inventory-deposit", deposits)

        unit.requestEquip(first)
        const result = unit.requestEquip(second)
        EventBus.off("inventory-deposit", deposits)

        expect(result).toBeDefined()
        expect(result).not.toBe(first)
        expect(result).not.toBe(second)
        expect([...unit.items]).toEqual([result])
        expect(arena.scene.availableItems.has(first)).toBe(false)
        expect(arena.scene.availableItems.has(second)).toBe(false)
        expect(holders(arena, result as Item, [unit])).toBe(1)
        expect(deposits).not.toHaveBeenCalled()
    })

    it("a full unit and a unit with Thief's Gloves refuse the item, and nothing moves", () => {
        const arena = idleArena()
        const full = character(arena)
        for (const key of ["warmog", "rabadon", "bramblevest"]) full.requestEquip(bagItem(arena, key))
        expect(full.items.size).toBe(3)
        const extra = bagItem(arena, "titanresolve")

        expect(full.requestEquip(extra)).toBeUndefined()
        expect(full.items.size).toBe(3)
        expect(holders(arena, extra, [full])).toBe(1)
        expect(arena.scene.availableItems.has(extra)).toBe(true)

        const gloved = character(arena)
        gloved.requestEquip(bagItem(arena, "thiefsgloves"))
        const refused = bagItem(arena, "warmog")
        const before = [...gloved.items].filter((item) => !item.temporarySource)

        expect(gloved.requestEquip(refused)).toBeUndefined()
        expect([...gloved.items].filter((item) => !item.temporarySource)).toEqual(before)
        expect(arena.scene.availableItems.has(refused)).toBe(true)
    })

    it("during combat equip and unequip requests change nothing; in preparation they work", () => {
        const arena = idleArena()
        const unit = character(arena)
        const equipped = bagItem(arena, "warmog")
        unit.requestEquip(equipped)
        const waiting = bagItem(arena, "rabadon")
        const combatStats = stats(unit)

        arena.scene.state = "fighting"
        expect(unit.requestEquip(waiting)).toBeUndefined()
        expect(unit.requestUnequip(equipped)).toBe(false)
        expect(unit.items.has(equipped)).toBe(true)
        expect(unit.items.has(waiting)).toBe(false)
        expect(arena.scene.availableItems.has(waiting)).toBe(true)
        expect(stats(unit)).toEqual(combatStats)

        arena.scene.state = "idle"
        expect(unit.requestUnequip(equipped)).toBe(true)
        expect(unit.requestEquip(waiting)).toBe(waiting)
        expect(arena.scene.availableItems.has(equipped)).toBe(true)
    })

    it("the player never rearranges monster items, even while preparing", () => {
        const arena = idleArena()
        const skeleton = arena.addEnemy(new Skeleton(arena.scene))
        const owned = ItemRegistry.create("warmog", arena.scene)
        skeleton.equipItem(owned)
        const offered = bagItem(arena, "rabadon")

        expect(skeleton.requestEquip(offered)).toBeUndefined()
        expect(skeleton.requestUnequip(owned)).toBe(false)
        expect([...skeleton.items]).toEqual([owned])
        expect(arena.scene.availableItems.has(offered)).toBe(true)
    })
})
