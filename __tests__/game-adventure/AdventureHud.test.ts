import { it, expect } from "vitest"
import { hudLayout, mapFit } from "../../src/game/systems/Adventure/AdventureHudLayout"
import { inventoryLayout } from "../../src/game/systems/Adventure/Economy/AdventureInventoryLayout"
import { command, type Layer } from "../../src/game/systems/Adventure/AdventureHudNavigation"
import { characterChanged, characterDetails, abilityState } from "../../src/game/systems/Adventure/AdventureCharacterPresentation"
import type { Creature } from "../../src/game/creature/Creature"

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
