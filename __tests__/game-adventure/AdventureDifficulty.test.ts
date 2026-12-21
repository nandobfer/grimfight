import { it, expect } from "vitest"
import { enemyFactors } from "../../src/game/systems/Adventure/Expedition/AdventureBalance"
import { AdventureRoster, validate } from "../../src/game/systems/Adventure/Expedition/AdventurePersistence"
import { AdventureEconomy } from "../../src/game/systems/Adventure/Economy/AdventureEconomy"
import { AdventureLoot } from "../../src/game/systems/Adventure/Economy/AdventureLoot"
import { AdventureLobby, nonce } from "../../src/game/systems/Adventure/Multiplayer/AdventureLobby"
import { readLobby } from "../../src/game/systems/Adventure/Multiplayer/AdventureProtocol"
import { economyLayout } from "../../src/game/systems/Adventure/Dungeon/DungeonEconomyLayout"
import { entryPosition, freeSpawn } from "../../src/game/systems/Adventure/AdventureGeometry"
import { generate, tile, world } from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"
import { DungeonGeometry } from "../../src/game/systems/Adventure/Dungeon/DungeonGeometry"
import { dungeons, type DungeonTheme } from "../../src/game/systems/Adventure/Dungeon/DungeonThemeRegistry"
import { capacity, humanLimit } from "../../src/game/systems/Adventure/Party/PartyLimits"
import { bossPlan } from "../../src/game/systems/Adventure/Expedition/AdventureBossPlan"

const config = { theme: "dark-dungeon", size: "small", floor: 1, seed: 12 } as const
const catalog = { components: () => ["bow"], completed: () => ["armor"], combinationResultFor: () => null }
const loot = new AdventureLoot(config, catalog)
const access = { position: { x: 0, y: 0 }, near: () => true, place: () => ({ x: 0, y: 0 }) }

it("conserva moedas de abates entre coletas concorrentes, baús, prêmios e mudança de grupo", () => {
    const ids = ["a", "b", "c", "d"]
    let a = new AdventureEconomy(loot, new Map(), ids)
    let sequence = 0
    function take(amount: number, source?: "common" | "strong" | "treasure" | "chest") {
        const id = `drop:${++sequence}`,
            action = { op: "use", id } as const
        const receipt = {}
        a.market.ground.push({ id, kind: "gold", amount, source, x: 0, y: 0 })
        a.run("a", sequence, action, access, receipt)
        const version = a.revision
        a.run("a", sequence, action, access)
        a.run("b", sequence, action, access)
        expect(a.revision).toBe(version)
        return receipt
    }
    expect(take(1, "common")).toEqual({ share: 0, pooled: true })
    take(2, "strong")
    for (const source of ["chest", "treasure", undefined] as const) expect(take(5, source)).toEqual({ share: 1 })
    expect(a.goldRemainder).toBe(3)
    expect(take(1, "common")).toEqual({ share: 1 })
    expect(a.goldRemainder).toBe(0)
    for (const wallet of a.players.values()) expect(wallet.gold).toBe(4)
    take(3, "common")
    a.prize(access.position)
    a.prize(access.position)
    expect(a.market.ground).toHaveLength(1)
    expect(a.goldRemainder).toBe(3)
    const saved = a.snapshot()
    a = new AdventureEconomy(loot, new Map(), ids.slice(0, 2), undefined, saved, a.goldRemainder)
    expect(take(1, "strong")).toEqual({ share: 2 })
    expect(a.goldRemainder).toBe(0)
    expect(new AdventureEconomy(loot, new Map(), ids).goldRemainder).toBe(0)
})

it("permite saldo histórico mesmo na retomada solo e rejeita saldo impossível", () => {
    const roster = new AdventureRoster()
    roster.seat("maximus")
    const save = roster.snapshot(config, [])
    for (const goldRemainder of [undefined, 0, humanLimit - 1]) validate({ ...save, goldRemainder }, catalog)
    for (const goldRemainder of [-1, 1.1, humanLimit, NaN]) expect(() => validate({ ...save, goldRemainder }, catalog)).toThrow()
})

it("usa a primeira vaga livre e valida J4 antes da barreira de geração", () => {
    const l = new AdventureLobby()
    const ids = ["a", "b", "c", "d"].map((c) => c.repeat(24))
    ids.slice(0, 3).forEach((id) => l.add(id))
    l.members.splice(1, 1)
    l.add(ids[3])
    expect(l.find(ids[3])?.slot).toBe(2)
    l.choose(ids[1], "laherce")
    l.choose(ids[2], "vania")
    l.choose(ids[3], "megumin")
    l.attempt = nonce()
    l.actors = structuredClone(l.members)
    expect(readLobby(l, l.attempt, ids[2])).toBeUndefined()
    l.boss = bossPlan(l.config)
    expect(readLobby(l, l.attempt, ids[2])?.actors).toHaveLength(4)
    expect(readLobby(l, l.attempt, ids[2])?.boss).toEqual(l.boss)
    l.actors[2].slot = 5
    expect(readLobby(l, l.attempt, ids[2])).toBeUndefined()
})

it("valida encontros históricos antes da assinatura, inclusive sem tesouro na seed atual", () => {
    const lobby = new AdventureLobby()
    lobby.config = config
    lobby.attempt = nonce()
    lobby.actors = structuredClone(lobby.members)
    lobby.boss = bossPlan(config)
    const map = generate(config, 24, {})
    lobby.materialized = {
        layout: economyLayout(map, config),
        encounters: map.rooms
            .filter((r) => r.role === "sala")
            .slice(0, 3)
            .map((room) => ({
                room: room.id,
                cost: 1,
                zone: 0,
                members: [{ name: "skeleton", origin: world(room), id: `${room.id}:0`, seed: 100, patrol: [] }],
            })),
    }
    expect(readLobby(lobby, lobby.attempt, "host")?.materialized).toEqual(lobby.materialized)
    lobby.materialized.encounters[0].members[0].name = "skeleton_king"
    expect(readLobby(lobby, lobby.attempt, "host")).toBeUndefined()
})

it.each(Object.keys(dungeons) as DungeonTheme[])("mantém os corpos separados na entrada de %s", (theme) => {
    for (const size of ["small", "medium", "large"] as const)
        for (const seed of [3, 4, 7, 9, 12, 14, 15, 42, 54, 182]) {
            const map = generate({ ...config, theme, size, seed }),
                geo = new DungeonGeometry(map),
                entry = world(map.room("entrada"))
            const obstacles = [...geo.walls]
            for (let slot = 1; slot <= humanLimit; slot++) {
                const { x, y } = entryPosition(entry, slot, tile)
                const body = { x: x - 20, y: y - 20, width: 40, height: 40 }
                expect(freeSpawn(body, geo.floor, obstacles)).toBe(true)
                obstacles.push(body)
            }
            for (const slot of [0, 1.2, humanLimit + 1]) expect(() => entryPosition(entry, slot, tile)).toThrow()
        }
})

it("aplica a mesma curva relativa a cada formação sem alterar a abertura", () => {
    for (const floor of [1, 2, 20, 1800])
        for (const boss of [true, false]) {
            const solo = enemyFactors(floor, 1, 0, boss)
            for (let h = 1; h <= humanLimit; h++)
                for (let n = 0; n <= capacity - h; n++) {
                    const result = enemyFactors(floor, h, n, boss)
                    expect(result.hp / solo.hp).toBeCloseTo(1 + 0.7 * (h - 1) + 0.3 * n)
                    expect(result.power / solo.power).toBeCloseTo(1 + 0.1 * (h - 1) + 0.04 * n)
                }
        }
    expect(enemyFactors(1, 1, 0).hp).toBeLessThan(enemyFactors(1, 1, 0, true).hp)
})
