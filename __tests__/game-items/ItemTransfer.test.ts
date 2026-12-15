import { describe, expect, it } from "vitest"
import {
    MAX_EQUIPPED_ITEMS,
    applyItemTransfer,
    canPlayerRearrangeItems,
    planItemTransfer,
    type ItemBag,
    type ItemOwner,
    type ItemTransferRules,
} from "../../src/game/systems/Items/ItemTransfer"

interface FakeItem {
    key: string
    id: number
    destroyed: boolean
}

let nextId = 0
function item(key: string): FakeItem {
    nextId += 1
    return { key, id: nextId, destroyed: false }
}

const COMPONENTS = new Set(["sword", "bow", "rod", "tear", "gloves"])
const RECIPES: Record<string, string> = { "bow+sword": "deathblade", "rod+tear": "archangel", "gloves+gloves": "thiefsgloves" }

const rules: ItemTransferRules<FakeItem> = {
    isComponent: (candidate) => COMPONENTS.has(candidate.key),
    isThiefsGloves: (candidate) => candidate.key === "thiefsgloves",
    isThiefsGlovesKey: (key) => key === "thiefsgloves",
    combine: (first, second) => RECIPES[[first.key, second.key].sort().join("+")] ?? null,
}

class FakeOwner implements ItemOwner<FakeItem> {
    readonly items = new Set<FakeItem>()
    detached: FakeItem[] = []
    attached: FakeItem[] = []
    refreshes = 0

    constructor(readonly name: string) {}

    detachItem(target: FakeItem) {
        this.detached.push(target)
        this.items.delete(target)
    }

    attachItem(target: FakeItem) {
        this.attached.push(target)
        this.items.add(target)
    }

    refreshStats() {
        this.refreshes += 1
    }

    equip(...entries: FakeItem[]) {
        entries.forEach((entry) => this.items.add(entry))
        return this
    }
}

class FakeBag implements ItemBag<FakeItem> {
    readonly items = new Set<FakeItem>()

    has(target: FakeItem) {
        return this.items.has(target)
    }

    delete(target: FakeItem) {
        return this.items.delete(target)
    }
}

function harness() {
    const bag = new FakeBag()
    const created: FakeItem[] = []
    const destroyed: FakeItem[] = []

    const effects = {
        bag,
        createItem: (key: string) => {
            const result = item(key)
            created.push(result)
            return result
        },
        destroyItem: (consumed: FakeItem) => {
            consumed.destroyed = true
            destroyed.push(consumed)
        },
    }

    const transfer = (moved: FakeItem, source: FakeOwner | undefined, target: FakeOwner) => {
        const plan = planItemTransfer(moved, source, target, rules)
        return { plan, owned: applyItemTransfer(moved, source, target, plan, effects) }
    }

    return { bag, created, destroyed, transfer }
}

/** Every item held anywhere, as the save would see it. */
function holdings(bag: FakeBag, ...owners: FakeOwner[]) {
    return [...bag.items, ...owners.flatMap((owner) => [...owner.items])]
}

/** Simulates a save + reload: only keys survive, grouped by holder. */
function reload(bag: FakeBag, ...owners: FakeOwner[]) {
    return {
        bag: [...bag.items].map((entry) => entry.key).sort(),
        owners: owners.map((owner) => [...owner.items].map((entry) => entry.key).sort()),
    }
}

function expectSingleOwnership(bag: FakeBag, ...owners: FakeOwner[]) {
    const all = holdings(bag, ...owners)
    expect(new Set(all).size).toBe(all.length)
    expect(all.every((entry) => !entry.destroyed)).toBe(true)
}

describe("item transfer phase gate", () => {
    it("only lets the player rearrange items while preparing", () => {
        expect(canPlayerRearrangeItems("idle")).toBe(true)
        expect(canPlayerRearrangeItems("fighting")).toBe(false)
    })
})

describe("combining from one character onto another", () => {
    it("consumes each component once and creates the result only on the target", () => {
        const { bag, created, destroyed, transfer } = harness()
        const sword = item("sword")
        const bow = item("bow")
        const a = new FakeOwner("a").equip(sword)
        const b = new FakeOwner("b").equip(bow)

        const { plan, owned } = transfer(sword, a, b)

        expect(plan.kind).toBe("merge")
        expect(a.detached).toEqual([sword])
        expect(b.detached).toEqual([bow])
        expect(destroyed).toEqual([sword, bow])
        expect(created).toHaveLength(1)
        expect(owned).toBe(created[0])
        expect(owned?.key).toBe(rules.combine(sword, bow))
        expect([...a.items]).toEqual([])
        expect([...b.items]).toEqual([owned])
        expect(bag.items.size).toBe(0)
        expectSingleOwnership(bag, a, b)
    })

    it("recalculates both characters after the combination", () => {
        const { transfer } = harness()
        const sword = item("sword")
        const a = new FakeOwner("a").equip(sword)
        const b = new FakeOwner("b").equip(item("bow"))

        transfer(sword, a, b)

        expect(a.refreshes).toBe(1)
        expect(b.refreshes).toBe(1)
    })

    it("keeps the same result after a save and reload", () => {
        const { bag, transfer } = harness()
        const sword = item("sword")
        const bow = item("bow")
        const a = new FakeOwner("a").equip(sword, item("rod"))
        const b = new FakeOwner("b").equip(bow)

        const { owned } = transfer(sword, a, b)
        const saved = reload(bag, a, b)

        expect(saved.owners[0]).toEqual(["rod"])
        expect(saved.owners[1]).toEqual([owned?.key])
        expect(saved.owners.flat()).not.toContain("sword")
        expect(saved.owners.flat()).not.toContain("bow")
        expect(saved.bag).toEqual([])
    })

    it("combines on a full target without exceeding its slots", () => {
        const { bag, transfer } = harness()
        const sword = item("sword")
        const a = new FakeOwner("a").equip(sword)
        const fillers = Array.from({ length: MAX_EQUIPPED_ITEMS - 1 }, () => item("tear"))
        const b = new FakeOwner("b").equip(item("bow"), ...fillers)

        const { plan } = transfer(sword, a, b)

        expect(plan.kind).toBe("merge")
        expect(b.items.size).toBeLessThanOrEqual(MAX_EQUIPPED_ITEMS)
        expectSingleOwnership(bag, a, b)
    })
})

describe("combining from the backpack", () => {
    it("takes the component out of the backpack and equips the result", () => {
        const { bag, created, transfer } = harness()
        const sword = item("sword")
        bag.items.add(sword)
        const b = new FakeOwner("b").equip(item("bow"))

        const { owned } = transfer(sword, undefined, b)

        expect(bag.items.has(sword)).toBe(false)
        expect(created).toHaveLength(1)
        expect([...b.items]).toEqual([owned])
        expectSingleOwnership(bag, b)
    })
})

describe("simple moves and refusals", () => {
    it("moves an item between characters with a single owner and fresh bonuses", () => {
        const { bag, transfer } = harness()
        const rod = item("rod")
        const a = new FakeOwner("a").equip(rod)
        const b = new FakeOwner("b").equip(item("sword"))

        const { plan, owned } = transfer(rod, a, b)

        expect(plan.kind).toBe("equip")
        expect(owned).toBe(rod)
        expect(a.items.has(rod)).toBe(false)
        expect(b.items.has(rod)).toBe(true)
        expect(a.refreshes).toBe(1)
        expect(b.refreshes).toBe(1)
        expect(bag.items.size).toBe(0)
        expectSingleOwnership(bag, a, b)
    })

    it("keeps the item on its character when the target is full without a recipe", () => {
        const { bag, created, destroyed, transfer } = harness()
        const rod = item("rod")
        const a = new FakeOwner("a").equip(rod)
        const b = new FakeOwner("b").equip(...Array.from({ length: MAX_EQUIPPED_ITEMS }, () => item("deathblade")))

        const { plan, owned } = transfer(rod, a, b)

        expect(plan).toEqual({ kind: "reject", reason: "full" })
        expect(owned).toBeUndefined()
        expect(a.items.has(rod)).toBe(true)
        expect(b.items.has(rod)).toBe(false)
        expect(a.detached).toEqual([])
        expect(b.detached).toEqual([])
        expect(a.refreshes + b.refreshes).toBe(0)
        expect(created).toEqual([])
        expect(destroyed).toEqual([])
        expectSingleOwnership(bag, a, b)
    })

    it("keeps a refused backpack item in the backpack", () => {
        const { bag, transfer } = harness()
        const rod = item("rod")
        bag.items.add(rod)
        const b = new FakeOwner("b").equip(...Array.from({ length: MAX_EQUIPPED_ITEMS }, () => item("deathblade")))

        const { owned } = transfer(rod, undefined, b)

        expect(owned).toBeUndefined()
        expect(bag.items.has(rod)).toBe(true)
        expectSingleOwnership(bag, b)
    })

    it("refuses anything on a character wearing Thief's Gloves without consuming it", () => {
        const { destroyed, transfer } = harness()
        const sword = item("sword")
        const a = new FakeOwner("a").equip(sword)
        const b = new FakeOwner("b").equip(item("thiefsgloves"))

        const { plan } = transfer(sword, a, b)

        expect(plan).toEqual({ kind: "reject", reason: "thiefsgloves" })
        expect(a.items.has(sword)).toBe(true)
        expect(destroyed).toEqual([])
    })

    it("refuses Thief's Gloves on a character that already has items", () => {
        const { transfer } = harness()
        const gloves = item("thiefsgloves")
        const a = new FakeOwner("a").equip(gloves)
        const b = new FakeOwner("b").equip(item("sword"))

        const { plan } = transfer(gloves, a, b)

        expect(plan).toEqual({ kind: "reject", reason: "thiefsgloves" })
        expect(a.items.has(gloves)).toBe(true)
        expect(b.items.has(gloves)).toBe(false)
    })

    it("refuses a combination that would create Thief's Gloves next to other items", () => {
        const { bag, created, destroyed, transfer } = harness()
        const gloves = item("gloves")
        const otherGloves = item("gloves")
        const completed = item("deathblade")
        const a = new FakeOwner("a").equip(gloves)
        const b = new FakeOwner("b").equip(otherGloves, completed)

        const { plan, owned } = transfer(gloves, a, b)

        expect(plan).toEqual({ kind: "reject", reason: "thiefsgloves" })
        expect(owned).toBeUndefined()
        expect(a.items.has(gloves)).toBe(true)
        expect([...b.items]).toEqual([otherGloves, completed])
        expect(created).toEqual([])
        expect(destroyed).toEqual([])
        expectSingleOwnership(bag, a, b)
    })

    it("creates Thief's Gloves when the consumed component was the target's only item", () => {
        const { transfer } = harness()
        const gloves = item("gloves")
        const a = new FakeOwner("a").equip(gloves)
        const b = new FakeOwner("b").equip(item("gloves"))

        const { plan, owned } = transfer(gloves, a, b)

        expect(plan.kind).toBe("merge")
        expect([...b.items]).toEqual([owned])
        expect(owned?.key).toBe("thiefsgloves")
    })

    it("lets items generated by Thief's Gloves join their wearer", () => {
        const generated = item("deathblade")
        const wearer = new FakeOwner("wearer").equip(item("thiefsgloves"))

        const plan = planItemTransfer(generated, undefined, wearer, { ...rules, ignoreThiefsGlovesRestriction: true })

        expect(plan.kind).toBe("equip")
    })

    it("treats a drop on the current owner as a no-op", () => {
        const { bag, transfer } = harness()
        const sword = item("sword")
        const a = new FakeOwner("a").equip(sword, item("bow"), item("rod"))

        const { plan, owned } = transfer(sword, a, a)

        expect(plan.kind).toBe("noop")
        expect(owned).toBe(sword)
        expect(a.attached).toEqual([])
        expect(a.detached).toEqual([])
        expect(a.items.has(sword)).toBe(true)
        expect(bag.items.has(sword)).toBe(false)
    })
})
