import { expect, it } from "vitest"
import { AdventureInventoryPresentation } from "../../src/game/systems/Adventure/Economy/AdventureInventoryPresentation"
import { inventoryLayout } from "../../src/game/systems/Adventure/Economy/AdventureInventoryLayout"
import { economy } from "../../src/game/systems/Adventure/Economy/AdventureEconomyBalance"
import type { EconomyView } from "../../src/game/systems/Adventure/Multiplayer/AdventureEconomyReplication"
import { moved, release } from "../../src/game/ui/PointerGesture"

const create = () =>
    new AdventureInventoryPresentation({
        components: () => ["rod"],
        completed: () => ["hat"],
        combinationResultFor: (a, b) => (a === b && a === "rod" ? "hat" : null),
    })
const first = { id: "i1", key: "rod" },
    second = { id: "i2", key: "rod" }
const snapshot = (inventory = [first, second]) =>
    ({
        panel: "shop",
        seq: 2,
        epoch: 1,
        market: { offers: [] },
        wallet: { inventory, equipped: [] },
        companions: { "npc:1": { equipped: [{ id: "i3", key: "rod" }] } },
        temporary: [],
    }) as unknown as EconomyView
const pointer = { clientX: 1, clientY: 3 }

it.each([
    [1280, 720],
    [1920, 1080],
    [390, 844],
    [390, 568],
    [320, 540],
    [390, 602],
    [844, 390],
])("limites e recorte em %i x %i", (w, h) => {
    for (const shop of [true, false]) {
        const layout = inventoryLayout(w, h, shop, Infinity)
        const { bag, shopBox, info, grid, cell, first } = layout
        for (const r of [bag, info, ...(shop ? [shopBox] : [])]) {
            expect(r.y).toBeGreaterThan(0)
            expect(r.x).toBeGreaterThan(0)
            expect(r.x + r.width).toBeLessThanOrEqual(w)
            expect(r.y + r.height).toBeLessThanOrEqual(h)
        }
        expect(shopBox.x + shopBox.width <= bag.x || shopBox.y + shopBox.height <= bag.y || !shop).toBe(true)
        for (const panel of shop ? [shopBox, bag] : [bag]) {
            expect(info.x + info.width <= panel.x || panel.y + panel.height <= info.y).toBe(true)
        }
        expect(cell(first * economy.columns).y).toBe(grid.y)
        expect(cell(economy.capacity - 1).y).toBeLessThan(grid.y + grid.height)
        if (first) {
            expect(layout.bar).toBeDefined()
            expect(cell(0).y).toBeLessThan(grid.y)
        }
    }
})

it.each([522, 568, 619])("usa a lateral quando a ficha não cabe sob a mochila em %i × 320", (width) => {
    const { bag, info } = inventoryLayout(width, 320, false, 0, true)
    expect(info.x).toBeGreaterThanOrEqual(0)
    expect(info.x + info.width).toBeLessThan(bag.x)
    expect(info.y).toBeGreaterThanOrEqual(54 + 96)
    expect(info.height).toBeGreaterThanOrEqual(110)
    expect(info.y + info.height).toBeLessThanOrEqual(320)
})

it.each([390, 447, 459])("separa a lateral, os slots e a ficha em batalha com %i px úteis", (height) => {
    const { bag, info, grid, compactBattle } = inventoryLayout(390, height, false, 0, true)
    expect(compactBattle).toBe(true)
    expect(bag.x).toBeGreaterThanOrEqual(100)
    expect(info.x).toBe(bag.x)
    expect(info.y).toBeGreaterThan(grid.y + grid.height)
    expect(info.height).toBeGreaterThanOrEqual(110)
    expect(info.y + info.height).toBeLessThanOrEqual(height)
})

it.each([460, 522, 539, 540])("reserva o topo da mochila com %i px úteis em retrato", (height) => {
    const { stacked, bag, info } = inventoryLayout(390, height, false, 0)
    expect(stacked).toBe(true)
    expect(bag.y).toBeGreaterThanOrEqual(48 + 96)
    expect(info.y).toBeGreaterThan(bag.y + bag.height)
    expect(info.height).toBeGreaterThanOrEqual(100)
    expect(info.y + info.height).toBeLessThanOrEqual(height)
})

it("conserva a identidade individual e invalida a seleção retirada remotamente", () => {
    const m = create()
    m.sync(snapshot())
    m.pick(first.id)
    m.sync(snapshot([second, first]))
    expect(m.selected).toBe(first.id)
    expect(m.resolve(first, { area: "bag", index: 0 }, pointer).intent).toEqual({ op: "pair", result: "hat", other: second.id })
    m.sync(snapshot([second]))
    expect(m.selected).toBe("")
})

it("recibo confirmado seleciona a cópia comprada e o ingrediente; full descarta o par", () => {
    const m = create()
    m.sync(snapshot([first]))
    const s = snapshot()
    s.purchase = { id: second.id, target: first.id, seq: s.seq }
    m.sync(s)
    expect([m.selected, m.pair]).toEqual([second.id, first.id])
    m.sync({ ...s, full: true })
    expect([m.selected, m.pair]).toEqual(["", ""])
})

it("protege o equipamento do NPC e retorna ao herói após dispensa", () => {
    const m = create()
    m.sync(snapshot())
    m.focus = "npc:1"
    const item = m.gear[0]
    m.pick(item.id)
    expect(m.resolve(item, "shop", pointer).intent.op).toBe("cancel")
    expect(m.resolve(item, "world", pointer).intent.op).toBe("cancel")
    m.sync({ ...snapshot(), companions: {} })
    expect(m.focus).toBeUndefined()
    expect(m.selected).toBe("")
})

it("distingue toque e mouse e libera a captura apenas uma vez", () => {
    const event = { clientX: 8, clientY: 0, pointerType: "touch" } as PointerEvent
    const start = { x: 0, y: 0 }
    expect(moved(event, start)).toBe(false)
    expect(moved({ ...event, pointerType: "mouse" } as PointerEvent, start)).toBe(true)
    let released = 0
    const element = { hasPointerCapture: () => !released, releasePointerCapture: () => released++ } as unknown as Element
    release(element, 2)
    release(element, 2)
    expect(released).toBe(1)
})
