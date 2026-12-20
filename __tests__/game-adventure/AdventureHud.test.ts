import { it, expect } from "vitest"
import { actionBox } from '../../src/game/systems/Adventure/AdventureTouchLayout'
import { hudLayout, mapFit, partyLayout, traitLayout } from "../../src/game/systems/Adventure/AdventureHudLayout"
import { inventoryLayout } from "../../src/game/systems/Adventure/Economy/AdventureInventoryLayout"
import { command, type Layer } from "../../src/game/systems/Adventure/AdventureHudNavigation"
import {
    characterChanged,
    characterDetails,
    abilityState,
    resourceLabel,
} from "../../src/game/systems/Adventure/AdventureCharacterPresentation"
import type { Creature } from "../../src/game/creature/Creature"

it("formats current and maximum independently of shield, including changed caps", () => {
    expect(resourceLabel(75, 100)).toBe("75/100 (75%)")
    expect(resourceLabel(30, 50)).toBe("30/50 (60%)")
    expect(resourceLabel(30, 30)).toBe("30/30 (100%)")
    expect(resourceLabel(0, 30)).toBe("0/30 (0%)")
    expect(resourceLabel(1, 3)).toBe("1/3 (33%)")
    expect(resourceLabel(2, 3)).toBe("2/3 (67%)")
    expect(resourceLabel(57, 200)).toBe("57/200 (29%)")
    expect(resourceLabel(1, 2.5)).toBe("1/2.5 (40%)")
    expect(resourceLabel(4, 3)).toBe("4/3 (100%)")
    for (const max of [0, -1, NaN, Infinity]) expect(resourceLabel(1, max)).toBe("")
})

it.each([
    [320, 320],
    [320, 375],
    [320, 400],
    [320, 447],
    [390, 568],
    [320, 568],
    [390, 540],
    [390, 844],
    [524, 320],
    [568, 320],
    [844, 390],
    [960, 540],
    [1366, 768],
])("fits party cards at %i × %i", (w, h) => {
    for (const battle of [false, true])
        for (const count of [0, 2, 5]) {
            const layout = hudLayout(w, h, battle)
            const group = partyLayout(layout, count, 3)
            const occupied = [layout.hero, layout.map, layout.move, layout.aim]
            if (battle) occupied.push(layout.boss)
            for (let i = 0; i < count; i++) {
                const r = group.box(i)
                const stacked = r.height === 45
                expect(r.width - (stacked ? 10 : 38)).toBeGreaterThanOrEqual(87)
                expect(r.y + r.height).toBeLessThanOrEqual(layout.move.y)
                for (const b of occupied)
                    expect(r.x + r.width <= b.x || b.x + b.width <= r.x || r.y + r.height <= b.y || b.y + b.height <= r.y).toBe(true)
                occupied.push(r)
            }
            const traits = traitLayout(layout, group.next, 3)
            for (let i = 0; i < 3; i++) {
                const r = traits.box(i)
                expect(r.width).toBeGreaterThanOrEqual(70)
                expect(r.x + r.width).toBeLessThanOrEqual(w)
                for (const b of occupied)
                    expect(r.x + r.width <= b.x || b.x + b.width <= r.x || r.y + r.height <= b.y || b.y + b.height <= r.y, JSON.stringify({r,b,battle})).toBe(true)
                occupied.push(r)
            }
            const {aim}=layout
            const obstacles=occupied.filter(b=>b!==aim&&b!==layout.move)
            const r=actionBox(w,h,{x:aim.x+aim.width/2,y:aim.y+aim.height/2},aim.width/2,obstacles,{width:w,height:h})
            for(const b of obstacles) expect(r.x+r.width<=b.x||r.y+r.height<=b.y||r.x>=b.x+b.width||r.y>=b.y+b.height).toBe(true)
        }
})

it("keeps full-width labels throughout short phone height transitions", () => {
    for (let h = 320; h <= 447; h++) {
        const layout = hudLayout(320, h, true)
        const group = partyLayout(layout, 5, 3)
        const card = group.box(4)
        expect(card.width - (card.height === 45 ? 10 : 38), `height ${h}`).toBeGreaterThanOrEqual(87)
        expect(card.y + card.height).toBeLessThanOrEqual(layout.move.y)
    }
})

it("leaves space for active traits above the movement control with a full party", () => {
    const layout = hudLayout(390, 568, false)
    const group = partyLayout(layout, 5, 3)
    expect(group.box(4).y + group.box(4).height).toBeLessThan(group.next)
    expect(group.next + 3 * 25 + 32).toBeLessThanOrEqual(layout.move.y)
})

it("reserves map shortcuts exclusively during play and restores the upper layer", () => {
    for (const key of ["KeyM", "Tab"]) {
        for (const layer of ["world", "map"] as const) expect(command(layer, key)).toBe("map")
        for (const layer of ["character", "shop", "bag", "confirm", "menu", "recruit", "ready", "debug", "waiting"] as Layer[])
            expect(command(layer, key)).toBe("ignore")
    }
    for (const layer of ["character", "shop", "bag", "world"] as const) expect(command(layer, "KeyC")).toBe("character")
    for (const layer of ["confirm", "character", "map", "ready"] as const) expect(command(layer, "Escape")).toBe(layer)
})
it.each([940,960,1024,1080,1366])('keeps the boss clear of the counters at width %i', w => {
    const { boss } = hudLayout(w, 600, true)
    expect(boss.y > 42 || boss.x + boss.width < w - 356).toBe(true)
})

it.each([320, 325, 327, 390])("keeps the closed-bag boss clear of the minimap at width %i", (width) => {
    const { boss, map, aim } = hudLayout(width, 568, true)
    expect(boss.x + boss.width < map.x || boss.y + boss.height < map.y).toBe(true)
    expect(map.width).toBeGreaterThan(0)
    expect(map.y + map.height).toBeLessThan(aim.y)
})
it.each([
    [1920, 1080],
    [1280, 720],
    [960, 540],
    [390, 844],
    [390, 568],
    [390, 540],
    [844, 390],
    [568, 320],
    [524, 320],
])("fits the entire floor and separates controls at %i × %i", (w, h) => {
    for (const [width, height] of [
        [930, 520],
        [460, 880],
    ]) {
        const f = mapFit(w, h, width, height)
        expect(f.x).toBeGreaterThan(0)
        expect(f.y).toBeGreaterThan(40)
        expect(f.y + height * f.scale).toBeLessThan(h)
        expect(f.x + width * f.scale).toBeLessThan(w)
    }
    const bag = inventoryLayout(w, h, false, 0, true)
    const { hero, boss, map, aim } = hudLayout(w, h, true, bag)
    expect(hero.x + hero.width).toBeLessThanOrEqual(boss.x)
    expect(map.y + map.height).toBeLessThan(aim.y)
    expect(boss.x + boss.width <= bag.bag.x || boss.y + boss.height <= bag.bag.y).toBe(true)
})
it.each([
    [320, 568],
    [390, 447],
    [390, 540],
    [524, 320],
    [568, 320],
    [844, 390],
    [960, 540],
    [1366, 768],
])("keeps potion targets reachable beside equipment at %i × %i", (w, h) => {
    for (const battle of [false, true]) {
        const bag = inventoryLayout(w, h, false, 0, battle)
        const layout = hudLayout(w, h, battle, bag)
        const count = bag.stacked || layout.hero.width < 175 ? 2 : 5
        const group = partyLayout(layout, count)
        const occupied = [bag.bag, bag.info, layout.hero]
        if (battle) occupied.push(layout.boss)
        for (let i = 0; i < count; i++) {
            const r = group.box(i)
            expect(r.width).toBeGreaterThanOrEqual(95)
            for (const b of occupied)
                expect(
                    r.x + r.width <= b.x || b.x + b.width <= r.x || r.y + r.height <= b.y || b.y + b.height <= r.y,
                    JSON.stringify({ r, b, battle }),
                ).toBe(true)
            occupied.push(r)
        }
    }
})
it("tracks effective movement, range and stacks outside economic panels and distinguishes shields from casts", () => {
    const u = {
        name: "maximus",
        baseMaxMana: 1,
        speed: 10,
        casting: false,
        manaLocked: false,
        shield: 80,
        items: [{ id: "item", expedition: { hits: 2 } }],
        calculateAttackRange: () => 123,
        getAbilityDescription: () => "Effective",
    }
    const unit = u as unknown as Creature
    const details = characterDetails(unit),
        last = { details, stats: {}, hits: { arcanist: 0, item: 2 } } as Parameters<typeof characterChanged>[0]
    expect(abilityState(details, 0, 1)).toBe("Carregando")
    expect(details.range).toBe(123)
    expect(characterChanged(last, unit)).toBe(false)
    u.speed++
    expect(characterChanged(last, unit)).toBe(true)
    u.speed--
    u.items[0].expedition.hits = 0
    expect(characterChanged(last, unit)).toBe(true)
    u.manaLocked = true
    expect(abilityState(characterDetails(unit), 0, 1)).toBe("Ativa")
    u.baseMaxMana = 0
    expect(abilityState(characterDetails(unit), 0, 1)).toBe("Passiva")
})
