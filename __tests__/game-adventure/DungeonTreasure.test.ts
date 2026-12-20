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
import { economy } from "../../src/game/systems/Adventure/Economy/AdventureEconomyBalance"

it.each(["small", "medium", "large"] as const)(
    "amostra real %s",
    (size) => {
        const defs = MonsterRegistry.normalDefinitions(),
            cr = (name: string) => defs.find((d) => d.name === name)!.challengeRating
        const stats = new Map<string, number[]>()
        for (let seed = 0; seed < 3000; seed++) {
            const c = { theme: "dark-dungeon" as const, size, seed, floor: 1 },
                map = generate(c),
                layout = economyLayout(map, c),
                loot = new AdventureLoot(c, ItemRegistry)
            const groups = encounters(map, c, defs),
                treasure = layout.chests.filter((o) => o.source === "treasure")
            if (seed === { small: 12, medium: 54, large: 14 }[size]) expect(map.treasure?.door).toBeDefined()
            if (seed === { small: 4, medium: 9, large: 7 }[size]) expect(map.treasure).toBeUndefined()
            if (treasure.length > 1 || layout.chests.length !== economy.commonChests[size] + treasure.length) throw Error(`Baús ${seed}`)
            const reserved = groups.filter((g) => map.rooms[g.room].role === "tesouro")
            if (
                reserved.length !== treasure.length ||
                reserved.some((g) => g.members.length !== 3 || map.links.filter((l) => l.a === g.room || l.b === g.room).length !== 1)
            )
                throw Error(`Guarda ${seed}`)
            if (map.treasure) {
                const { entry, guards, chest, room } = map.treasure
                const points = [chest, ...guards.map((g) => g.origin)]
                if (entry === map.room("entrada").id || reserved[0].room !== room || new Set(points.map((p) => p.x + ":" + p.y)).size !== 4)
                    throw Error(`Reserva ${seed}`)
                if (
                    guards.filter((g) => g.name === "skeleton").length !== 2 ||
                    guards.filter((g) => g.name === "skeleton_archer").length !== 1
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
            let guards = 0
            for (const g of groups)
                for (const u of g.members) {
                    const roll = loot.roll(cr(u.name) > cr("skeleton") ? "strong" : "common", u.id)
                    if (map.rooms[g.room].role === "tesouro") guards += roll.gold
                    rolls.push({ room: g.room, ...roll })
                }
            for (const key of ["total", treasure.length ? "yes" : "no"]) {
                const s = stats.get(key) ?? Array(14).fill(0)
                stats.set(key, s)
                s[0]++
                for (let n = 1; n <= 3; n++) {
                    const sum = (first: boolean) =>
                        rolls.reduce((v, r) => v + (!first || route.includes(r.room) ? Math.floor(r.gold / n) : 0), 0)
                    s[n] += sum(false)
                    s[n + 3] += Number(sum(false) >= economy.component.price)
                    s[n + 6] += Number(sum(true) >= economy.component.price)
                }
                s[10] += guards
                s[11] += treasure.reduce((v, t) => v + loot.roll(t.source, t.id).gold, 0)
                for (const r of rolls) for (const key of r.keys) s[ItemRegistry.isComponent({ key }) ? 12 : 13]++
            }
        }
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
