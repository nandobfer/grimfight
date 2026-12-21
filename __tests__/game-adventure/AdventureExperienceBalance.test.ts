import { expect, it, vi } from "vitest"
import { writeFileSync } from "node:fs"
const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis, { Phaser: createPhaserRuntimeStub() }).Phaser
})
vi.mock(
    "phaser",
    () =>
        new Proxy(
            { __esModule: true },
            { get: (o, k) => (k === "default" ? runtime : k in o ? Reflect.get(o, k) : Reflect.get(runtime, k)), has: () => true },
        ),
)
import "../support/creatureWorld"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { AdventureExperience, type Experience } from "../../src/game/systems/Adventure/Expedition/AdventureExperience"
import { curves, heroFactor } from "../../src/game/systems/Adventure/Expedition/AdventureBalance"
import { generate, type DungeonLayout } from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"
import { encounters } from "../../src/game/systems/Adventure/Dungeon/DungeonEncounters"

function path(map: DungeonLayout, from: number, to: number) {
    const seen = new Set([from]),
        queue = [[from]]
    for (const route of queue) {
        const at = route.at(-1)
        if (at === to) return route
        for (const { a, b } of map.links) {
            if (a !== at && b !== at) continue
            const next = a === at ? b : a
            if (!seen.has(next)) queue.push([...route, next])
            seen.add(next)
        }
    }
    throw Error("rota desconectada")
}

it("compara duas curvas sobre a mesma população ao longo de descidas consecutivas", () => {
    const definitions = MonsterRegistry.normalDefinitions(),
        cr = (name: string) => definitions.find((d) => d.name === name)!.challengeRating
    const rows = [
        "size,seed,floor,curve,route,rooms,encounters,population,common,strong,commonXP,strongXP,level,xp,factor,bossXP,nextLevel,nextXP,firstLevelKills",
    ]
    const seeds = [42, 182, ...Array.from({ length: 28 }, (_, i) => i)]
    for (const size of ["small", "medium", "large"] as const)
        for (const seed of seeds) {
            const states = new Map<string, Experience>()
            for (let floor = 1; floor <= 20; floor++) {
                const config = { size, seed, floor, theme: "dark-dungeon" as const },
                    map = generate(config)
                const groups = encounters(map, config, definitions)
                const sources = groups.flatMap((g) =>
                    g.members.map((m) => ({ id: m.id, room: g.room, strong: cr(m.name) > cr("skeleton") })),
                )
                const start = map.room("entrada").id,
                    end = map.room("chefe").id
                const rooms = path(map, start, end)
                const routes = { short: [...rooms], partial: [] as number[], full: [] as number[] }
                for (const [route, portion] of [
                    ["partial", 0.67],
                    ["full", 1],
                ] as const) {
                    for (const { room } of groups) {
                        if (groups.filter((g) => rooms.includes(g.room)).length >= Math.round(groups.length * portion)) break
                        if (rooms.includes(room)) continue
                        const detour = path(map, start, room).slice(1)
                        rooms.splice(1, 0, ...detour, ...detour.slice(0, -1).reverse(), start)
                    }
                    routes[route] = [...rooms]
                }
                for (const [name, curve] of Object.entries(curves))
                    for (const [route, visited] of Object.entries(routes)) {
                        const key = name + route,
                            xp = new AdventureExperience(states.get(key), curve)
                        xp.prepare(floor, sources)
                        let common = 0,
                            strong = 0,
                            a = 0,
                            b = 0
                        let firstLevelKills = 0
                        for (const m of sources)
                            if (visited.includes(m.room)) {
                                const n = xp.claim(m.id)
                                if (!firstLevelKills && xp.progress.level > 1) firstLevelKills = common + strong + 1
                                if (xp.claim(m.id) !== 0) throw Error('XP duplicada')
                                if (!Number.isInteger(n) || n <= 0) throw Error("recompensa inválida")
                                if (m.strong) {
                                    strong++
                                    b += n
                                } else {
                                    common++
                                    a += n
                                }
                            }
                        if (route === "full") expect(a + b).toBe(Math.round(curve.budget * (1 + curve.growth * (floor - 1))))
                        const before = xp.snapshot(),
                            boss = xp.claim("king")
                        states.set(key, xp.snapshot())
                        if ([1, 2, 5, 10, 20].includes(floor))
                            rows.push(
                                [
                                    size,
                                    seed,
                                    floor,
                                    name,
                                    route,
                                    visited.join(":"),
                                    groups.length,
                                    sources.length,
                                    common,
                                    strong,
                                    a,
                                    b,
                                    before.level,
                                    before.xp,
                                    heroFactor(before.level, curve).toFixed(2),
                                    boss,
                                    xp.progress.level,
                                    xp.progress.xp,
                                    floor === 1 ? firstLevelKills : '',
                                ].join(","),
                            )
                    }
            }
        }
    if (process.env.XP_CSV) writeFileSync(process.env.XP_CSV, rows.join("\n") + "\n")
}, 60000)
