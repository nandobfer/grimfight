import { it, expect, vi } from "vitest"
import { AdventureLobby, invite, nonce, commandValid, messages, reservedMs } from "../../src/game/systems/Adventure/Multiplayer/AdventureLobby"
import { AdventurePrediction, Sequence } from "../../src/game/systems/Adventure/Multiplayer/AdventurePrediction"
import { DungeonLayout, world } from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"
import { DungeonGeometry } from "../../src/game/systems/Adventure/Dungeon/DungeonGeometry"
import { DungeonVisibility } from "../../src/game/systems/Adventure/Dungeon/DungeonVisibility"
import { reachable } from "../../src/game/systems/Adventure/AdventureTargeting"
import { AdventureEnemySimulation } from "../../src/game/systems/Adventure/AdventureEnemySimulation"
import { AdventureSession } from "../../src/game/systems/Adventure/Multiplayer/AdventureSession"
import { AdventureProtocol, readLobby } from "../../src/game/systems/Adventure/Multiplayer/AdventureProtocol"
import { version } from "../../src/game/systems/Adventure/Multiplayer/AdventureLobby"

it("fragments ordered full state, accepts concurrent movement and rejects unknown versions", () => {
    const codec = new AdventureProtocol(),
        parts: string[] = []
    const packet = { v: version, room: nonce(), attempt: nonce(), kind: "frame", data: "a".repeat(50000) }
    codec.encode(packet, false, (s) => parts.push(s))
    expect(parts.length).toBeGreaterThan(1)
    for (const text of parts.slice(0, -1)) expect(codec.decode(text, false)).toBeUndefined()
    const state = { ...packet, data: 1 }
    expect(codec.decode(JSON.stringify(state), true)).toEqual(state)
    expect(codec.decode(parts.at(-1)!, false)).toEqual(packet)
    expect(codec.decode(JSON.stringify({ ...state, v: "legacy" }), false)).toBeUndefined()
    expect(codec.decode("{", false)).toBeUndefined()
})
it("recusa clientes da formação anterior ao progresso próprio dos NPCs (party-7)", () => {
    const codec = new AdventureProtocol()
    expect(version.split(":")).toContain("party-7")
    const packet = { v: version, room: nonce(), attempt: nonce(), kind: "formation", data: 1 }
    expect(codec.decode(JSON.stringify(packet), true)).toEqual(packet)
    expect(codec.decode(JSON.stringify({ ...packet, v: version.replace("party-7", "party-6") }), true)).toBeUndefined()
})
it("rejects malformed or duplicate roster members before scene construction", () => {
    const lobby = new AdventureLobby(),
        id = "1".repeat(24)
    lobby.add(id)
    expect(readLobby(lobby, "", id)?.find(id)).toBeDefined()
    lobby.members[1].hero = "maximus"
    expect(readLobby(lobby, "", id)).toBeUndefined()
    expect(readLobby({ ...lobby, members: [null] }, "", id)).toBeUndefined()
})

it("D1 resolves concurrent claims once, limits the roster and freezes admission at start", () => {
    const l = new AdventureLobby()
    l.add("a")
    l.add("b")
    expect(l.add("c")).toBeUndefined()
    expect(l.add("d")).toBe(messages.full)
    l.choose('c','vania')
    l.ready('c',0,true)
    l.choose("a", "laherce")
    expect(l.choose("b", "laherce")).toBe(messages.busy)
    l.choose("b", "megumin")
    l.ready("a", 0, true)
    l.ready("b", 0, true)
    expect(l.canStart).toBe(true)
    l.configure("large", "42")
    l.ready("a", 0, true)
    expect(l.find("a")!.ready).toBe(false)
    expect(l.canStart).toBe(false)
    l.attempt = "one"
    expect(l.add("d")).toBe(messages.started)
})
it("D4 invalidates readiness on selection and rejects an incompatible seed", () => {
    const l = new AdventureLobby()
    l.add("a")
    l.choose("a", "laherce")
    l.ready("a", 0, true)
    l.choose("a", "megumin")
    expect(l.canStart).toBe(false)
    l.configure("medium", "-1")
    l.ready("a", 1, true)
    expect(l.canStart).toBe(false)
    expect(reservedMs).toBe(30000)
})
it("starts solo without touching network or persistent state", () => {
    const launch = vi.fn()
    const s = new AdventureSession(launch)
    s.configure("medium", "42")
    s.start()
    expect(s.net).toBeUndefined()
    expect(launch).toHaveBeenCalledWith({ kind: "adventure", hero: "maximus", config: s.lobby.config })
})
it("validates invitation and packet identity, finite unit vectors and attempt", () => {
    const room = nonce()
    expect(invite(room.toLowerCase())).toBe(room)
    expect(invite(room + "-host")).toBeUndefined()
    const c = { moveX: 1, moveY: 0, aimX: 0, aimY: 1, sequence: 1, playerId: "a", encounterId: "run" }
    expect(commandValid(c, "a", "run")).toBe(true)
    for (const aimSource of ["mouse", "touch"] as const) expect(commandValid({ ...c, aimSource }, "a", "run")).toBe(true)
    expect(commandValid({ ...c, aimX: 0, aimY: 0, aimSource: "touch" }, "a", "run")).toBe(true)
    expect(version.split(":")).toContain("aim-1")
    for (const change of [
        { aimSource: "pen" as "touch" },
        { aimSource: null as unknown as "touch" },
        { moveY: 1 },
        { aimX: Infinity },
        { sequence: -1 },
        { playerId: "b" },
        { encounterId: "old" },
        { interaction: { x: 0, y: NaN } },
    ])
        expect(commandValid({ ...c, ...change }, "a", "run")).toBe(false)
})
it("rejects duplicate, inverted and malformed event revisions", () => {
    const seq = new Sequence()
    expect([1, 1, 3, 2, NaN, 4].map((n) => seq.accept(n))).toEqual([true, false, true, false, false, true])
})
it("replays only pending commands without crossing closed geometry", () => {
    const p = new AdventurePrediction()
    p.push({ x: 10, y: 0, sequence: 1 })
    p.push({ x: 5, y: 0, sequence: 2 })
    const body = { x: 100, y: 0, width: 4, height: 4 },
        start = { x: 0, y: 0 }
    expect(p.reconcile(start, body, 1, body, []).x).toBe(5)
    expect(p.reconcile(start, body, 1, body, [{ ...body, x: 6 }]).x).toBe(0)
    expect(p.reconcile(start, body, 2, body, [])).toEqual(start)
})
it("keeps predicted visibility transient and invalidates cached exploration on recovery", () => {
    const map = new DungeonLayout(40, 20, 1)
    map.carve(1, 1, 38, 18)
    const sight = new DungeonVisibility(new DungeonGeometry(map), false)
    sight.update(world({ x: 31, y: 8 }))
    expect(sight.floorView.some(Boolean)).toBe(true)
    sight.update(world({ x: 4, y: 8 }))
    expect(sight.explored.some(Boolean)).toBe(false)
    expect(sight.floorMemory.some(Boolean)).toBe(false)
    sight.explored[351] = 1
    sight.floorMemory.fill(-1)
    sight.clearMemory()
    expect(sight.changes).toContain(351)
    expect(sight.explored.some(Boolean)).toBe(false)
    expect(sight.floorMemory.some(Boolean)).toBe(false)
})
it("D6 composes distant light sources, preserves partial memory and removes dead sight", () => {
    const map = new DungeonLayout(40, 20, 1)
    map.carve(1, 1, 38, 18)
    const a = world({ x: 4, y: 8 }),
        b = world({ x: 31, y: 8 }),
        s = new DungeonVisibility(new DungeonGeometry(map))
    s.update(a, [a, b])
    const k = 8 * 40 + 31
    expect(s.visible[k]).toBe(1)
    const memory = s.floorMemory.slice()
    expect(memory.some((x) => x !== 0 && x !== -1)).toBe(true)
    s.update(a, [a])
    expect(s.visible[k]).toBe(0)
    expect(s.explored[k]).toBe(1)
    expect(s.floorMemory).toEqual(memory)
    const enemy = { ...b, id: "enemy", visible: false, canBeTargeted: true, health: 1, active: true }
    expect(reachable(a, enemy, 3000, [], true)).toBe(true)
    expect(reachable(a, enemy, 3000, [{ x: 600, y: 0, width: 40, height: 1000 }], true)).toBe(false)
    const group = new AdventureEnemySimulation()
    group.agents.push({ actor: enemy, invalidate: vi.fn() } as unknown as (typeof group.agents)[number])
    group.update(a, [a, b])
    expect(group.band).toBe("near")
})
