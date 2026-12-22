import { it, expect, vi } from "vitest"
const runtime = await vi.hoisted(
    async () => Object.assign(globalThis, { Phaser: (await import("../support/phaserRuntimeStub")).createPhaserRuntimeStub() }).Phaser,
)
vi.mock(
    "phaser",
    () =>
        new Proxy(
            { __esModule: true },
            { get: (o, k) => (k === "default" ? runtime : (Reflect.get(o, k) ?? Reflect.get(runtime, k))), has: () => true },
        ),
)
import "../support/creatureWorld"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { generate } from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"
import { encounters } from "../../src/game/systems/Adventure/Dungeon/DungeonEncounters"
import { economyLayout } from "../../src/game/systems/Adventure/Dungeon/DungeonEconomyLayout"
import { AdventureLoot } from "../../src/game/systems/Adventure/Economy/AdventureLoot"
import { chestBonus, economy } from "../../src/game/systems/Adventure/Economy/AdventureEconomyBalance"

import { dungeons } from "../../src/game/systems/Adventure/Dungeon/DungeonThemeRegistry"
import { writeFileSync } from "node:fs"
const themes = Object.keys(dungeons) as (keyof typeof dungeons)[]
for (const theme of themes)
    it.each(["small", "medium", "large"] as const)(
        `${theme} amostra real %s`,
        (size) => {
            const defs = MonsterRegistry.definitions(),
                cr = (name: string) => defs.find((d) => d.name === name)!.challengeRating
            const stats = new Map<string, number[]>()
            for (let seed = 0; seed < 3000; seed++) {
                const c = { theme, size, seed, floor: 1 },
                    map = generate(c),
                    layout = economyLayout(map, c),
                    loot = new AdventureLoot(c, ItemRegistry)
                const groups = encounters(map, c, defs),
                    treasure = layout.chests.filter((o) => o.source === "treasure")
                if (theme === "dark-dungeon" && seed === { small: 12, medium: 54, large: 14 }[size])
                    expect(map.treasure?.door).toBeDefined()
                if (theme === "dark-dungeon" && seed === { small: 4, medium: 9, large: 7 }[size]) expect(map.treasure).toBeUndefined()
                if (treasure.length > 1 || layout.chests.length !== economy.commonChests[size] + treasure.length)
                    throw Error(`Baús ${seed}`)
                const reserved = groups.filter((g) => map.rooms[g.room].role === "tesouro")
                if (
                    reserved.length !== treasure.length ||
                    reserved.some((g) => g.members.length !== 3 || map.links.filter((l) => l.a === g.room || l.b === g.room).length !== 1)
                )
                    throw Error(`Guarda ${seed}`)
                if (map.treasure) {
                    const { entry, guards, chest, room } = map.treasure
                    const points = [chest, ...guards.map((g) => g.origin)]
                    if (
                        entry === map.room("entrada").id ||
                        reserved[0].room !== room ||
                        new Set(points.map((p) => p.x + ":" + p.y)).size !== 4
                    )
                        throw Error(`Reserva ${seed}`)
                    if (
                        guards.filter((g) => g.name === dungeons[theme].family[0]).length !== 2 ||
                        guards.filter((g) => g.name === dungeons[theme].family[1]).length !== 1
                    )
                        throw Error(`Composição ${seed}`)
                }
                const route = [map.room("loja").id],
                    parent = new Map([[map.room("entrada").id, -1]])
                for (const [id] of parent)
                    for (const { a, b } of map.links) {
                        const next = a === id ? b : b === id ? a : -1
                        if (next >= 0 && !parent.has(next)) parent.set(next, id)
                    }
                while (parent.get(route.at(-1)!)! >= 0) route.push(parent.get(route.at(-1)!)!)
                const rolls = layout.chests.map((o) => ({ room: Number(o.id.split(":")[1]), ...loot.roll(o.source, o.id) }))
                const direct = [map.room("chefe").id]
                while (parent.get(direct.at(-1)!)! >= 0) direct.push(parent.get(direct.at(-1)!)!)
                const ordinary = groups.length - treasure.length
                if (
                    new Set(groups.map((g) => g.room)).size !== groups.length ||
                    groups[0].members.length !== 1 ||
                    groups[0].members[0].name !== dungeons[theme].family[0]
                )
                    throw Error(`Encontros ${seed}`)
                let guards = 0
                for (const g of groups)
                    for (const u of g.members) {
                        const roll = loot.roll(cr(u.name) > cr("skeleton") ? "strong" : "common", u.id)
                        if (map.rooms[g.room].role === "tesouro") guards += roll.gold
                        rolls.push({ room: g.room, ...roll })
                    }
                for (const key of ["total", treasure.length ? "yes" : "no"]) {
                    const s = stats.get(key) ?? Array(22).fill(0)
                    stats.set(key, s)
                    s[0]++
                    for (let n = 1; n <= 4; n++) {
                        const sum = (first: boolean) => {
                            let remainder = 0
                            return rolls.reduce((v, r, i) => {
                                if (first && !route.includes(r.room)) return v
                                const monster = i >= layout.chests.length
                                const amount = r.gold + (monster ? remainder : layout.chests[i].source === 'chest' ? chestBonus(size,n) : 0)
                                if (monster) remainder = amount % n
                                return v + Math.floor(amount / n)
                            }, 0)
                        }
                        const full = sum(false)
                        s[n] += full
                        s[n + 4] += Number(full >= economy.component.price)
                        s[n + 8] += Number(sum(true) >= economy.component.price)
                    }
                    s[13] += guards
                    s[14] += ordinary
                    s[15] += 1 - ordinary / map.rooms.filter((r) => r.role === "sala").length
                    s[16] += rolls.length - layout.chests.length
                    s[17] += groups.filter((g) => direct.includes(g.room)).length
                    for (const r of rolls) {
                        s[18] += r.gold
                        s[19] += Number(r.potion)
                        for (const key of r.keys) s[ItemRegistry.isComponent({ key }) ? 20 : 21]++
                    }
                }
            }
            if (process.env.GRI214_OUT)
                writeFileSync(
                    `${process.env.GRI214_OUT}/${theme}-${size}.csv`,
                    [...stats]
                        .map(([key, s]) => [theme, size, key, s[0], ...s.slice(1).map((v) => (v / s[0]).toFixed(4))].join(","))
                        .join("\n") + "\n",
                )
            if (process.env.ADVENTURE_SAMPLE)
                for (const [key, s] of stats)
                    console.log(
                        size,
                        key,
                        s[0],
                        s
                            .slice(1)
                            .map((x) => (x / s[0]).toFixed(3))
                            .join(" "),
                    )
            expect(stats.get("total")![0]).toBe(3000)
            const total = stats.get("total")!
            const ratio = total[14] / total[0] / { small: 3.5, medium: 7, large: 11.5 }[size]
            expect(ratio).toBeGreaterThan(1.3)
            expect(ratio).toBeLessThan(1.4)
            expect(total[15] / total[0]).toBeLessThan(0.5)
            expect(stats.get("yes")![0]).toBeLessThan(stats.get("no")![0])
        },
        60000,
    )
it.each(["small", "medium", "large"] as const)("contingência e andares avançados: %s", (size) => {
    for (const seed of [0, 12, 54, 14, 0xffffffff])
        for (const floor of [1, 17, 1800])
            for (const tries of [1, 24]) {
                const c = { theme: "dark-dungeon" as const, size, seed, floor },
                    map = generate(c, tries)
                const restored = generate(c, tries, { treasure: map.treasure })
                expect(restored.cells).toEqual(map.cells)
                expect(restored.rooms).toEqual(map.rooms)
                expect(economyLayout(restored, c)).toEqual(economyLayout(map, c))
                expect(map.rooms.filter((r) => r.role === "tesouro").length).toBe(Number(!!map.treasure))
            }
})
