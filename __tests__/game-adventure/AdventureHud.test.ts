import { it, expect, describe } from "vitest"
import { actionBox } from '../../src/game/systems/Adventure/AdventureTouchLayout'
import {
    alertSpot,
    bagPanels,
    bossParts,
    cardParts,
    heroParts,
    hudAlpha,
    hudLayout,
    hudScale,
    hudScaleRange,
    mapAlpha,
    mapFit,
    partyLayout,
    secondaryAlpha,
    traitLayout,
    traitPanel,
    type HudLayout,
} from "../../src/game/systems/Adventure/AdventureHudLayout"
import { inventoryLayout } from "../../src/game/systems/Adventure/Economy/AdventureInventoryLayout"
import { command, type Layer } from "../../src/game/systems/Adventure/AdventureHudNavigation"
import {
    abilityRing,
    characterChanged,
    characterDetails,
    abilityState,
    experienceInfo,
    resourceLabel,
} from "../../src/game/systems/Adventure/AdventureCharacterPresentation"
import { requirement } from "../../src/game/systems/Adventure/Expedition/AdventureExperience"
import type { Creature } from "../../src/game/creature/Creature"
import type { Rect } from "../../src/game/systems/Items/InventoryBagLayout"

it("a ficha mostra a barra do grupo para o herói e a barra própria para o NPC", () => {
    const party = { level: 4, xp: 30, total: 700 }, npc = { level: 2, xp: 12, total: 150 }
    expect(experienceInfo(party)).toEqual({ info: `XP: 30/${requirement(4)} · Faltam ${requirement(4) - 30}` })
    const own = experienceInfo(party, npc)
    expect(own.info).toBe(`XP: 12/${requirement(2)} · Desde ingresso: 150`)
    expect(own.rule).toBeTruthy()
    expect(own.rule).not.toMatch(/grupo|andar/i)
})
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

const clear = (a: Rect, b: Rect) => a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y
const inside = (r: Rect, w: number, h: number) => r.x >= 0 && r.y >= 0 && r.x + r.width <= w && r.y + r.height <= h
const center = (r: Rect) => r.x + r.width / 2

const portrait = [[320, 568], [360, 640], [390, 844], [390, 568], [390, 540]]
const landscape = [[568, 320], [524, 320], [667, 375], [844, 390]]
const tablet = [[768, 1024], [1024, 768]]
const desktop = [[960, 540], [1280, 720], [1366, 768], [1920, 1080]]
const sweep = Array.from({ length: 447 - 310 + 1 }, (_, i) => [320, 310 + i])
const matrix = [...portrait, ...landscape, ...tablet, ...desktop, ...sweep]

// Everything the world HUD draws with the bag closed, in drawing order.
function world(l: HudLayout, count: number) {
    const group = partyLayout(l, count)
    const cards = Array.from({ length: count }, (_, i) => group.box(i))
    const { pill } = traitLayout(l, group.next)
    return { group, cards, pill }
}

describe("brief alert placement", () => {
    const hits = (a: Rect, b: Rect) => !clear(a, b)
    const box = (c: { x: number; y: number }, width: number, height: number) => ({ x: c.x - width / 2, y: c.y - height / 2, width, height })

    it("keeps the preferred point when it is free", () => {
        expect(alertSpot(390, 540, 120, 18, { x: 195, y: 458 }, [])).toEqual({ x: 195, y: 458 })
    })

    it.each([[390, 540], [390, 844], [844, 390], [568, 320], [1280, 720]])("moves the XP alert off the open bag and its inspector at %i × %i", (w, h) => {
        for (const shop of [false, true]) {
            const bag = inventoryLayout(w, h, shop, 0, true)
            const l = hudLayout(w, h, true, bag, shop)
            const group = partyLayout(l, 5)
            const obstacles = [...bagPanels(l, shop), l.hero, l.strip, l.chest, ...Array.from({ length: 5 }, (_, i) => group.box(i))]
            expect(bagPanels(l, shop)).toContainEqual(bag.info)
            const spot = alertSpot(w, h, 120, 18, { x: w / 2, y: h - 82 }, obstacles)
            const r = box(spot, 120, 18)
            expect(inside(r, w, h)).toBe(true)
            for (const o of obstacles) expect(hits(r, o), JSON.stringify({ w, h, shop, r, o })).toBe(false)
        }
    })

    it("stays where it was while that spot remains free", () => {
        const last = { x: 100, y: 60 }
        expect(alertSpot(390, 540, 120, 18, { x: 195, y: 458 }, [], last)).toBe(last)
        expect(alertSpot(390, 540, 120, 18, { x: 195, y: 458 }, [{ x: 0, y: 40, width: 390, height: 40 }], last)).toEqual({ x: 195, y: 458 })
    })
})

describe("fixed-corner HUD", () => {
    it.each(matrix)("keeps every element apart and on screen at %i × %i", (w, h) => {
        for (const battle of [false, true])
            for (let count = 0; count <= 5; count++) {
                const l = hudLayout(w, h, battle)
                const { cards, pill } = world(l, count)
                const fixed = [l.hero, l.strip, l.chest, l.map, l.move, l.aim, ...(battle ? [l.boss] : [])]
                const all = [...fixed, ...cards, pill]
                const context = JSON.stringify({ w, h, battle, count })
                for (const r of all) expect(inside(r, w, h), context + JSON.stringify(r)).toBe(true)
                for (let i = 0; i < all.length; i++)
                    for (let j = i + 1; j < all.length; j++)
                        if (!(all[i] === l.strip && all[j] === l.chest))
                            expect(clear(all[i], all[j]), context + JSON.stringify([all[i], all[j]])).toBe(true)
                expect(l.map.width).toBeGreaterThan(0)
                // The touch action anchors clear of every HUD element.
                const obstacles = all.filter((b) => b !== l.aim && b !== l.move)
                const r = actionBox(w, h, { x: l.aim.x + l.aim.width / 2, y: l.aim.y + l.aim.height / 2 }, l.aim.width / 2, obstacles, { width: w, height: h })
                for (const b of obstacles) expect(clear(r, b)).toBe(true)
            }
    })

    it.each(matrix)("sizes cards and pill independently of allies and traits at %i × %i", (w, h) => {
        const l = hudLayout(w, h, true)
        const sizes = new Set<string>()
        for (let count = 0; count <= 5; count++) {
            const { cards, pill } = world(l, count)
            for (const r of [...cards, pill]) sizes.add(`${r.width}x${r.height}`)
        }
        // One card size and one pill size.
        expect(sizes.size).toBe(2)
    })

    it.each(matrix)("places the boss bar below the counters and within the hero band at %i × %i", (w, h) => {
        const l = hudLayout(w, h, true)
        const { boss, hero, strip } = l
        expect(boss.y).toBeGreaterThanOrEqual(strip.y + strip.height)
        expect(boss.y + boss.height).toBeLessThanOrEqual(hero.y + hero.height)
        expect(boss.width).toBeLessThanOrEqual(0.6 * w)
        expect(boss.width).toBeLessThanOrEqual(560)
        expect(boss.width).toBeGreaterThan(0)
        const parts = bossParts(boss, l.s)
        expect(parts.bar.y + parts.bar.height).toBeLessThanOrEqual(boss.y + boss.height)
        expect(boss.x).toBeGreaterThan(hero.x + hero.width)
        if (Math.abs(center(boss) - w / 2) > 0.5) {
            // Narrow portraits centre it in the free band between the hero and the screen edge.
            const band = { left: hero.x + hero.width, right: w - hero.x }
            expect(Math.abs(boss.x - band.left - (band.right - boss.x - boss.width))).toBeLessThanOrEqual(2 * (boss.x - band.left))
            expect(boss.x + boss.width).toBeLessThanOrEqual(band.right)
        }
    })

    it.each([...landscape, ...tablet, ...desktop])("centres the boss on screen outside narrow portraits at %i × %i", (w, h) => {
        const l = hudLayout(w, h, true)
        expect(Math.abs(center(l.boss) - w / 2)).toBeLessThan(0.5)
    })

    it.each([[320, 568], [360, 640], [390, 844]])("moves the boss into the band beside the hero in narrow portrait %i × %i", (w, h) => {
        const l = hudLayout(w, h, true)
        const left = l.hero.x + l.hero.width
        expect(Math.abs(center(l.boss) - w / 2)).toBeGreaterThan(0.5)
        // Equal margins on both sides of the band: the gap to the hero and the screen margin.
        expect(Math.abs(l.boss.x - left - (w - l.boss.x - l.boss.width) - (l.boss.x - left - l.hero.x))).toBeLessThanOrEqual(1)
    })

    it.each(matrix)("opens the trait list above the controls and left of the bag at %i × %i", (w, h) => {
        for (const battle of [false, true])
            for (const count of [0, 3, 5]) {
                const l = hudLayout(w, h, battle)
                const { pill } = world(l, count)
                const r = traitPanel(l, pill)
                expect(r.height, JSON.stringify({ w, h, count })).toBeGreaterThan(60)
                expect(r.y + r.height).toBeLessThanOrEqual(l.move.y)
                expect(r.y + r.height).toBeLessThanOrEqual(l.aim.y)
                expect(r.x + r.width).toBeLessThanOrEqual(l.chest.x)
                expect(clear(r, l.hero)).toBe(true)
                expect(clear(r, pill)).toBe(true)
                // The minimap's tap zone is drawn later; the list and its × must not share its area.
                expect(clear(r, l.map), JSON.stringify({ w, h, count, r, map: l.map })).toBe(true)
                if (battle) expect(clear(r, l.boss)).toBe(true)
            }
    })


    it.each(matrix)("keeps resource numbers readable at %i × %i", (w, h) => {
        const l = hudLayout(w, h, true)
        const card = cardParts(partyLayout(l, 5).box(0), l.s)
        const hero = heroParts(l.hero, l.s)
        // Effective number font is 10 px times the scale; rows must hold it.
        expect(10 * l.s).toBeGreaterThanOrEqual(10)
        for (const row of [card.health, card.mana, hero.health, hero.mana]) {
            expect(row.height).toBeGreaterThanOrEqual(10)
            expect(row.width).toBeGreaterThanOrEqual(95)
        }
        expect(hero.xp.width).toBe(hero.health.width)
        expect(hero.xp.y).toBeGreaterThanOrEqual(hero.mana.y + hero.mana.height)
        expect(hero.xp.y + hero.xp.height).toBeLessThanOrEqual(l.hero.y + l.hero.height)
    })

    it("scales monotonically within its bounds", () => {
        let last = 0
        for (let side = 100; side <= 3000; side += 10) {
            const s = hudScale(side, side * 2)
            expect(s).toBeGreaterThanOrEqual(last)
            expect(s).toBeGreaterThanOrEqual(hudScaleRange.min)
            expect(s).toBeLessThanOrEqual(hudScaleRange.max)
            expect(hudScale(side * 2, side)).toBe(s)
            last = s
        }
    })

    it("fades only the secondary HUD during the boss fight", () => {
        expect(secondaryAlpha(false)).toBe(1)
        expect(secondaryAlpha(true)).toBe(hudAlpha.secondary)
        expect(hudAlpha.secondary).toBeLessThan(1)
        expect(mapAlpha(true)).toBeLessThan(mapAlpha(false))
    })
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
    expect(clear(boss, bag.bag)).toBe(true)
})

it.each([...portrait, ...landscape, ...tablet, ...desktop, [390, 447]])("keeps potion targets reachable beside equipment and the shop at %i × %i", (w, h) => {
    for (const battle of [false, true])
        for (const shop of [false, true]) {
            const bag = inventoryLayout(w, h, shop, 0, battle)
            const l = hudLayout(w, h, battle, bag, shop)
            const occupied = [bag.bag, bag.info, ...(shop ? [bag.shopBox] : []), l.hero, l.strip, ...(battle ? [l.boss] : [])]
            for (const r of occupied.slice(3)) for (const b of occupied.slice(0, 3)) expect(clear(r, b), JSON.stringify({ w, h, shop, battle, r, b })).toBe(true)
            if (shop) continue
            const all = partyLayout(l, 5)
            const count = all.capacity >= 5 ? 5 : 2
            const group = partyLayout(l, count)
            for (let i = 0; i < count; i++) {
                const r = group.box(i)
                expect(inside(r, w, h)).toBe(true)
                expect(cardParts(r, l.s).health.width).toBeGreaterThanOrEqual(87)
                for (const b of occupied) expect(clear(r, b), JSON.stringify({ r, b, battle })).toBe(true)
                occupied.push(r)
            }
        }
})

it("draws the ability ring for each state", () => {
    expect(abilityRing({ passive: true, active: false }, 0, 0)).toEqual({ state: "Passiva", progress: 0 })
    expect(abilityRing({ passive: false, active: true }, 0, 80)).toEqual({ state: "Ativa", progress: 1 })
    expect(abilityRing({ passive: false, active: false }, 80, 80)).toEqual({ state: "Pronta", progress: 1 })
    const charging = abilityRing({ passive: false, active: false }, 20, 80)
    expect(charging.state).toBe("Carregando")
    expect(charging.progress).toBeCloseTo(20 / 80)
    expect(abilityRing({ passive: false, active: false }, -5, 80).progress).toBe(0)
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

it("publishes Fervor expiry and changes to the Legion count independently", () => {
    const shared = {
        baseMaxMana: 100,
        casting: false,
        speed: 10,
        items: [],
        calculateAttackRange: () => 32,
        getAbilityDescription: () => "",
    }
    const godric = { ...shared, name: "godric", texture: { key: "godric_fervor" } }
    const maximus = { ...shared, name: "maximus", manaLocked: true, legion: { active: true, state: { count: 4 } } }
    const godricUnit = godric as unknown as Creature
    const maximusUnit = maximus as unknown as Creature
    const godricDetails = characterDetails(godricUnit)
    const maximusDetails = characterDetails(maximusUnit)
    expect(godricDetails).toMatchObject({ active: true, legionCount: undefined })
    expect(maximusDetails).toMatchObject({ active: true, legionCount: 4 })
    const hits = { arcanist: 0 }
    const stats = {} as NonNullable<Parameters<typeof characterChanged>[0]>["stats"]
    godric.texture.key = "godric"
    maximus.legion.state.count = 6
    expect(characterChanged({ details: godricDetails, stats, hits }, godricUnit)).toBe(true)
    expect(characterChanged({ details: maximusDetails, stats, hits }, maximusUnit)).toBe(true)
    expect(abilityState(characterDetails(godricUnit), 30, 100)).toBe("Carregando")
    expect(characterDetails(maximusUnit)).toMatchObject({ active: true, legionCount: 6 })
})
