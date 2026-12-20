import { it, expect, vi } from "vitest"
const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis, { Phaser: createPhaserRuntimeStub() }).Phaser
})
vi.mock("phaser", () => new Proxy({ __esModule: true }, {
    get: (o, k) => k === "default" ? runtime : k in o ? Reflect.get(o, k) : Reflect.get(runtime, k), has: () => true,
}))
import { AdventureEconomyReplication } from "../../src/game/systems/Adventure/Multiplayer/AdventureEconomyReplication"
import { AdventureCombatEvents } from "../../src/game/systems/Adventure/Multiplayer/AdventureCombatEvents"
import { AdventureRecruitment } from "../../src/game/systems/Adventure/Party/AdventureRecruitment"
it.each([
    ["accept", "decline"],
    ["decline", "accept"],
    ["npc:2", "npc:1"],
    ["accept", "accept"],
])("resolve uma vez %s × %s", (first, second) => {
    const r = new AdventureRecruitment(),
        join = vi.fn(() => true)
    r.set("grok")
    const key = r.key
    const decide = (action: string) => r.decide(key, action, 2, ["npc:1", "npc:2"], join)
    expect(decide(first)).toBe(true)
    expect(decide(second)).toBe(false)
    r.set("grok")
    expect(decide(first)).toBe(false)
    expect(r.offer).toBe("grok")
    expect(join).toHaveBeenCalledTimes(first === "decline" ? 0 : 1)
})
it("preserva oferta se não existe posição para entrar", () => {
    const r = new AdventureRecruitment()
    r.set("arthas")
    expect(r.decide(r.key, "npc:1", 1, ["npc:1"], () => false)).toBe(false)
    expect(r.offer).toBe("arthas")
})

it("autoriza uma decisão próxima após a consulta e ignora sequências antigas, andar incorreto e participantes indisponíveis", () => {
    const recruitment = new AdventureRecruitment()
    recruitment.set("vania")
    const id = "guest", unit = { active: true, health: 1, items: [], stopMoving: vi.fn() }
    const member = { unit, controller: { browsing: false }, epoch: 0, encounter: { phase:'playing', playerId: id, command: { moveX: 1 } } }
    const authority = { panels: new Map(), players: new Map([[id, { playerId: id }]]), revision: 0, sequences: new Map() }
    const connection = { online: true }, nearby = vi.fn(() => true), decide = vi.fn(() => true)
    const send = vi.fn()
    const receiver = Object.assign(Object.create(AdventureEconomyReplication.prototype), {
        authority, party: [member], config: { floor: 1 }, sent: new Map(), world: { sync: vi.fn() },
        session: { lobby: { find: () => connection }, send }, gear: { temporary: () => [] },
        formation: { npc:new Map(), recruitment, nearby, decide, snapshot: () => ({}) },
    }) as AdventureEconomyReplication
    const use = (seq: number, other?: string, floor = 1, key = recruitment.key) =>
        receiver.receive(id, "economy", { floor, seq, action: { op: "use", id: key, other } })
    use(1, "accept")
    expect(decide).not.toHaveBeenCalled()
    use(2)
    expect(member.controller.browsing).toBe(true)
    expect(member.encounter.command).toBeUndefined()
    expect(member.epoch).toBe(1)
    use(2, "accept")
    use(3, "accept", 2)
    connection.online = false
    use(4, "accept")
    connection.online = true
    unit.health = 0
    use(5, "accept")
    unit.health = 1
    nearby.mockReturnValueOnce(false)
    use(6, "accept")
    use(7, "accept", 1, "recruit:0")
    expect(decide).not.toHaveBeenCalled()
    use(8, "accept")
    use(8, "accept")
    expect(decide).toHaveBeenCalledTimes(1)
    expect(member.controller.browsing).toBe(false)
    expect(member.epoch).toBe(2)
    expect(send).toHaveBeenLastCalledWith("economy-state", expect.objectContaining({ panel: "", seq: 8 }), false, id)
})

it("um evento de morte atrasado não afeta o novo índice de ator", () => {
    const fresh = { active: true, body: { enable: true }, stopMoving: vi.fn() }
    const actors = [undefined, fresh]
    const events = new AdventureCombatEvents({} as never, { host: false } as never, actors as never, new Map(), vi.fn())
    events.receive({ action: "death", index: 0, seq: 1 })
    expect(fresh.active).toBe(true)
    events.receive({ action: "death", index: 1, seq: 2 })
    expect(fresh.active).toBe(false)
})
