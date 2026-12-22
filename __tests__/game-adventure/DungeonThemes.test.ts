import { expect, it } from "vitest"
import { generate, presets, tile, valid, type Config } from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"
import { dungeons, exclusiveTheme } from "../../src/game/systems/Adventure/Dungeon/DungeonThemeRegistry"
import { encounters } from "../../src/game/systems/Adventure/Dungeon/DungeonEncounters"
import { economyLayout } from "../../src/game/systems/Adventure/Dungeon/DungeonEconomyLayout"
import { hasDetour } from "../../src/game/systems/Adventure/Dungeon/DungeonValidation"
import { AdventureLobby } from "../../src/game/systems/Adventure/Multiplayer/AdventureLobby"
import { readLobby } from "../../src/game/systems/Adventure/Multiplayer/AdventureProtocol"
import { lanes, patterns } from "../../src/game/systems/Adventure/Expedition/SanctuaryAttacks"
import { crosses, exits, hit, type Strike } from "../../src/game/systems/Adventure/Expedition/AdventureStrike"
import { readFileSync } from "node:fs"
import sharp from "sharp"

// Nodes are intersections of four open tiles. This tests clearance even
// when turning, where an ordinary flood fill could accept a corner pinch.
function widePaths(map: ReturnType<typeof generate>) {
    const { width, cells, rooms } = map
    const start = map.room('entrada')
    const queue = [start.y * width + start.x]
    const seen = new Uint8Array(cells.length)
    const offsets = [1, -1, width, -width]
    for (const i of queue) for (const d of offsets) {
        const k = i + d
        if (seen[k] || !cells[k] || !cells[k-1] || !cells[k-width] || !cells[k-width-1]) continue
        seen[k] = 1
        queue.push(k)
    }
    return rooms.every(r => seen[r.y * width + r.x])
}

for (const theme of Object.keys(dungeons) as Config['theme'][]) {
    const family = dungeons[theme].family
    it(`${theme}: a família não traz espécie exclusiva de outra masmorra`, () => {
        for (const name of family) expect([undefined, theme], name).toContain(exclusiveTheme(name))
    })
    const definitions = family.map((name, i) => ({ name, challengeRating: 1 + i * 0.5 }))
    for (const size of Object.keys(presets) as Config["size"][])
        it(`${theme} ${size}: mil plantas e contingência`, () => {
            let treasures = 0
            for (let i = -1; i < 1000; i++) {
                const c = { theme, size, seed: i === 999 ? 0xffffffff : Math.max(i, 0), floor: 1 + Math.abs(i % 13) }
                const map = generate(c, i < 0 ? 0 : 24),
                    boss = map.room("chefe"),
                    start = map.room("entrada"),
                    w = map.width
                if (i >= 0 && i % 200 === 0) expect(generate(c)).toEqual(map)
                const open = map.distances(),
                    closed = map.distances(true)
                const accessible = ({ x, y }: { x: number; y: number }) => closed[Math.floor(y / tile) * w + Math.floor(x / tile)] >= 0
                const graph = map.rooms.map(() => [] as number[])
                for (const { a, b } of map.links) {
                    graph[a].push(b)
                    graph[b].push(a)
                }
                expect(hasDetour(graph, start.id, map.room("recrutamento").id)).toBe(true)
                if (theme === "infernal-throne" || theme === "abyssal-void") {
                    expect(map.bridges.size).toBeGreaterThan(0)
                    expect([...map.channels].every(k=>!map.cells[k])).toBe(true)
                    expect([...map.bridges].every(k=>map.cells[k])).toBe(true)
                }
                if (theme !== 'frozen-cathedral') expect(widePaths(map), JSON.stringify(c)).toBe(true)
                expect(closed[boss.y * w + boss.x]).toBe(-1)
                expect(
                    map.cells.every((v, k) => !v || open[k] >= 0),
                    JSON.stringify(c),
                ).toBe(true)
                const loot = economyLayout(map, c)
                expect([loot.shop, ...loot.chests].every(accessible)).toBe(true)
                if (map.treasure) {
                    treasures++
                    expect(map.treasure.guards.every((g) => family.includes(g.name))).toBe(true)
                }
                const groups = encounters(map, c, definitions)
                expect(
                    groups.every(
                        (g) =>
                            g.members.length > 0 &&
                            g.members.length <= 3 &&
                            g.members.every(
                                (m) => family.includes(m.name) && accessible(m.origin) && m.patrol.length && m.patrol.every(accessible),
                            ),
                    ),
                ).toBe(true)
                expect(map.free(boss.x + 3, boss.y + 3)).toBe(['dark-dungeon','forgotten-forest','necropolis','abyssal-void'].includes(theme))
                for (const side of [-1, 1])
                    for (const d of [2, 3])
                        for (const offset of [-2, -1, 0, 1, 2]) {
                            if (!map.free(boss.x + side * d, boss.y + offset) || !map.free(boss.x + offset, boss.y + side * d))
                                throw Error(`Formação bloqueada: ${JSON.stringify(c)}`)
                        }
            }
            expect(treasures).toBeGreaterThan(0)
        }, 120000)
    it(`${theme}: máscara, folhas e normais alinhadas`, async () => {
        const path = "public/assets/arenas/" + theme + "-adventure"
        const { frames } = JSON.parse(readFileSync(path + ".json", "utf8"))
        for (let i = 1; i <= 15; i++) expect(frames["wall" + i]).toBeDefined()
        for (const gate of ["gate", "door"])
            for (const suffix of ["", "v"]) for (let i = 0; i <= 5; i++) expect(frames[gate + i + suffix]).toBeDefined()
        const { width, height } = await sharp(path + ".png").metadata()
        expect(await sharp(path + "-normal.png").metadata()).toMatchObject({ width, height })
    })
    it(`${theme}: a mudança de tema invalida a confirmação do convidado`, () => {
        const l = new AdventureLobby()
        if (theme === 'dark-dungeon') l.configure('small','42','dragons-lair')
        const id = "a".repeat(24)
        l.add(id)
        l.choose(id, "laherce")
        l.ready(id, l.revision, true)
        expect(l.canStart).toBe(true)
        l.configure("small", "42", theme)
        expect(l.canStart).toBe(false)
        expect(readLobby(l, "", id)?.config.theme).toBe(theme)
        expect(valid({ ...l.config, theme: "constructor" as Config["theme"] })).toBe(false)
    })
    if (theme === 'dragons-lair' || theme === 'dark-dungeon') continue // No compound lanes.
    it(`${theme}: aviso composto, interseção, esquiva e recuperação por JSON`, () => {
        const origin = { x: 400, y: 400 }
        for (const kind of ['necropolis','celestial-temple','abyssal-void'].includes(theme) ? [2] : theme === "infernal-throne" ? [3] : [1, 3])
            for (const rage of [false, true]) {
                const attack = patterns[theme][kind]
                const s: Strike = {
                    kind,
                    solar: attack.solar,
                    shape: attack.shape,
                    origin,
                    angle: 0,
                    length: 0,
                    radius: attack.radius,
                    duration: attack.duration,
                    remaining: attack.duration,
                    points: [origin],
                }
                if (attack.shape !== 'strip') throw Error(attack.name)
                s.lanes = lanes(s, origin, attack.layout === 'grid', rage, 0, attack.wide)
                const saved = JSON.parse(JSON.stringify(s))
                for (const line of s.lanes) {
                    expect(hit(saved, line.points[0])).toBe(true)
                    expect(crosses(saved, line.origin, line.points[0])).toBe(true)
                }
                const options = exits(saved, origin, 5)
                expect(options.length).toBeGreaterThan(0)
                expect(options.every((q) => !hit(saved, q))).toBe(true)
            }
    })
}
