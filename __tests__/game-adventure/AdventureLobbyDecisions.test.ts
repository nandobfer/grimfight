import { afterEach, describe, expect, it, vi } from "vitest"
import { AdventureRoster, type Save } from "../../src/game/systems/Adventure/Expedition/AdventurePersistence"
import { AdventureSession } from "../../src/game/systems/Adventure/Multiplayer/AdventureSession"
import { messages } from "../../src/game/systems/Adventure/Multiplayer/AdventureLobby"
import { companions } from "../../src/game/systems/Adventure/Party/AdventureRecruitment"
import { capacity } from "../../src/game/systems/Adventure/Party/PartyLimits"
import type { Pilot } from "../../src/game/systems/Adventure/AdventureTypes"
import { AdventureEconomy } from "../../src/game/systems/Adventure/Economy/AdventureEconomy"
import { AdventureLoot } from "../../src/game/systems/Adventure/Economy/AdventureLoot"
import { economy } from "../../src/game/systems/Adventure/Economy/AdventureEconomyBalance"

const config = { floor: 2, seed: 42, size: "medium", theme: "dark-dungeon" } as const
const sessions: AdventureSession[] = []
afterEach(() => {
    for (const s of sessions.splice(0)) s.close()
})

/** Host resuming a cooperative expedition with `recruits` companions and two more saved heroes. */
function resumed(recruits = 0) {
    const roster = new AdventureRoster()
    roster.seat("maximus")
    const seats = [roster.seat("laherce"), roster.seat("megumin"), roster.seat("vania")]
    const members = Array.from({ length: recruits }, (_, i) => ({
        name: companions[i],
        owner: "maximus" as const,
        serial: i + 1,
        equipped: [{ key: "armor", id: `gear${i}` }],
    }))
    let save: Save = roster.snapshot(config, members)
    const launch = vi.fn()
    const s = new AdventureSession(launch, () => structuredClone(save))
    sessions.push(s)
    vi.spyOn(s, "connect").mockImplementation(() => {})
    const send = vi.spyOn(s, "send")
    s.resume(structuredClone(save), false)
    const choose = (id: string, hero: Pilot, token = "") => s["receive"](id, { kind: "choose", attempt: "", room: "", v: "", data: [hero, token] }, false)
    const join = (id: string, hero?: Pilot, token?: string) => {
        s.lobby.add(id)
        if (hero) {
            choose(id, hero, token)
            s.lobby.ready(id, s.lobby.revision, true)
        }
    }
    const replace = (next: Save) => (save = next)
    const busyTo = (id: string) => send.mock.calls.filter(([kind, data, , to]) => kind === "error" && data === messages.busy && to === id).length
    return { s, seats, launch, choose, join, replace, busyTo, current: () => save, answer: (value: boolean | number[] | undefined) => s.decide(s.decision!.ticket, value) }
}

describe("decisões do anfitrião no lobby", () => {
    it("atende os pedidos sem credencial em ordem e recusa os negados", () => {
        const { s, seats, choose, join, busyTo, answer } = resumed()
        join("a")
        join("b")
        choose("a", seats[0].hero)
        choose("b", seats[1].hero)
        expect(s.decision).toMatchObject({ kind: "authorize", id: "a", slot: 2, hero: seats[0].hero })
        answer(true)
        expect(s.lobby.find("a")?.hero).toBe(seats[0].hero)
        expect(s.decision).toMatchObject({ kind: "authorize", id: "b", hero: seats[1].hero })
        answer(false)
        expect(s.lobby.find("b")?.hero).toBeUndefined()
        expect(busyTo("b")).toBe(1)
        expect(s.decision).toBeUndefined()
    })
    it("credencial válida dispensa a autorização", () => {
        const { s, seats, choose, join } = resumed()
        join("a")
        choose("a", seats[0].hero, seats[0].token)
        expect(s.decision).toBeUndefined()
        expect(s.lobby.find("a")?.hero).toBe(seats[0].hero)
    })
    it("descarta o pedido de quem sai da sala", () => {
        const { s, seats, choose, join } = resumed()
        join("a")
        choose("a", seats[0].hero)
        const ticket = s.decision!.ticket
        s["remove"]("a", true)
        expect(s.decision).toBeUndefined()
        s.decide(ticket, true)
        expect(s.lobby.find("a")).toBeUndefined()
    })
    it("uma resposta ao pedido que saiu da tela não aprova o próximo da fila", () => {
        const { s, seats, choose, join, answer } = resumed()
        join("a")
        join("b")
        choose("a", seats[0].hero)
        choose("b", seats[1].hero)
        const shown = s.decision!.ticket
        // "a" leaves while the host is pressing Autorizar; "b" takes over the same dialog.
        s["remove"]("a", true)
        s.decide(shown, true)
        expect(s.lobby.find("b")?.hero).toBeUndefined()
        expect(s.decision).toMatchObject({ kind: "authorize", id: "b", hero: seats[1].hero })
        expect(s.decision!.ticket).not.toBe(shown)
        answer(true)
        expect(s.lobby.find("b")?.hero).toBe(seats[1].hero)
    })
    it("um pedido substituído pelo mesmo jogador invalida a resposta antiga", () => {
        const { s, seats, choose, join } = resumed()
        join("a")
        choose("a", seats[0].hero)
        const shown = s.decision!.ticket
        choose("a", seats[1].hero)
        s.decide(shown, true)
        expect(s.lobby.find("a")?.hero).toBeUndefined()
        expect(s.decision).toMatchObject({ id: "a", hero: seats[1].hero })
    })
    it("não entrega um herói tomado por outro jogador enquanto o diálogo estava aberto", () => {
        const { s, seats, choose, join, busyTo, answer } = resumed()
        join("a")
        join("b")
        choose("a", seats[0].hero)
        choose("b", seats[0].hero, seats[0].token)
        expect(s.lobby.find("b")?.hero).toBe(seats[0].hero)
        answer(true)
        expect(s.lobby.find("a")?.hero).toBeUndefined()
        expect(s.lobby.find("b")?.hero).toBe(seats[0].hero)
        expect(busyTo("a")).toBe(1)
    })
    it("um novo pedido do mesmo jogador substitui o pendente", () => {
        const { s, seats, choose, join, answer } = resumed()
        join("a")
        choose("a", seats[0].hero)
        choose("a", seats[1].hero)
        expect(s.decision).toMatchObject({ id: "a", hero: seats[1].hero })
        answer(true)
        expect(s.lobby.find("a")?.hero).toBe(seats[1].hero)
        expect(s.decision).toBeUndefined()
    })
    it("não autoriza se a expedição retomada mudou enquanto o diálogo estava aberto", () => {
        const { s, seats, choose, join, busyTo, current, answer } = resumed()
        join("a")
        choose("a", seats[0].hero)
        s.roster = new AdventureRoster(structuredClone(current()))
        answer(true)
        expect(s.lobby.find("a")?.hero).toBeUndefined()
        expect(busyTo("a")).toBe(1)
    })
    it("não autoriza depois que a tentativa começou", () => {
        const { s, seats, choose, join, answer } = resumed()
        join("a")
        choose("a", seats[0].hero)
        s.lobby.attempt = "started"
        answer(true)
        expect(s.lobby.find("a")?.hero).toBeUndefined()
    })
})

describe("dispensa de companheiros ao reunir o grupo", () => {
    const full = capacity - 1
    it("exige exatamente o excedente e só então inicia", () => {
        const { s, seats, join, launch, current, answer } = resumed(full)
        join("a", seats[0].hero, seats[0].token)
        const excess = full + s.lobby.members.length - capacity
        s.start()
        expect(s.decision).toEqual({
            kind: "dismiss",
            ticket: expect.any(Number),
            excess,
            members: current().members.map(({ name, serial }) => ({ name, serial })),
        })
        expect(launch).not.toHaveBeenCalled()
        answer([])
        expect(s.decision).toMatchObject({ kind: "dismiss", excess })
        answer(Array.from({ length: excess + 1 }, (_, i) => i))
        expect(s.decision).toMatchObject({ kind: "dismiss", excess })
        answer([0, 0])
        expect(launch).not.toHaveBeenCalled()
        answer(Array.from({ length: excess }, (_, i) => i))
        expect(s.decision).toBeUndefined()
        expect(launch).toHaveBeenCalledTimes(1)
        expect(s.roster.saved?.members).toHaveLength(full - excess)
        expect(s.roster.dismissed.map((i) => i.id)).toEqual(
            current()
                .members.slice(0, excess)
                .flatMap((m) => m.equipped!.map((i) => i.id)),
        )
    })
    it("uma resposta à dispensa que já foi republicada é ignorada", () => {
        const { s, seats, join, launch } = resumed(full)
        join("a", seats[0].hero, seats[0].token)
        join("b", seats[1].hero, seats[1].token)
        s.start()
        const shown = s.decision!
        const excess = shown.kind === "dismiss" ? shown.excess : 0
        s["remove"]("b", true)
        s.decide(shown.ticket, Array.from({ length: excess }, (_, i) => i))
        const next = s.decision!
        expect(next).toMatchObject({ kind: "dismiss", excess: excess - 1 })
        s.decide(shown.ticket, Array.from({ length: excess - 1 }, (_, i) => i))
        expect(launch).not.toHaveBeenCalled()
        expect(s.decision).toEqual(next)
    })
    it.each(["de cima para baixo", "de baixo para cima"])("devolve primeiro os equipamentos do companheiro escolhido primeiro (%s)", (direction) => {
        const { s, seats, join, launch, current, answer } = resumed(full)
        join("a", seats[0].hero, seats[0].token)
        join("b", seats[1].hero, seats[1].token)
        s.start()
        const excess = s.decision!.kind === "dismiss" ? s.decision!.excess : 0
        expect(excess).toBeGreaterThan(1)
        const rows = Array.from({ length: excess }, (_, i) => i)
        const order = direction === "de cima para baixo" ? rows : rows.reverse()
        const gear = (i: number) => current().members[i].equipped!
        answer(order)
        expect(launch).toHaveBeenCalledTimes(1)
        expect(s.roster.dismissed).toEqual(order.flatMap(gear))
        // With room for a single item, the first choice takes the bag slot and the rest goes to the entrance.
        const loot = new AdventureLoot(config, { components: () => ["bow"], completed: () => ["armor"], combinationResultFor: () => null })
        const a = new AdventureEconomy(loot, new Map(), ["host"])
        const bag = a.players.get("host")!.inventory
        bag.push(...Array.from({ length: economy.capacity - 1 }, (_, i) => ({ key: "bow", id: `b${i}` })))
        const access = { position: { x: 1, y: 1 }, place: () => ({ x: 1, y: 1 }), near: () => true, companion: () => undefined }
        a.restoreReturns("host", [], [...s.roster.dismissed], access)
        expect(bag.at(-1)).toEqual(gear(order[0])[0])
        expect(a.market.ground.map((g) => (g.kind === "item" ? g.item.id : ""))).toEqual(order.slice(1).flatMap(gear).map((i) => i.id))
    })
    it("cancelar não inicia nem lança", () => {
        const { s, seats, join, launch, answer } = resumed(full)
        join("a", seats[0].hero, seats[0].token)
        s.start()
        expect(() => answer(undefined)).not.toThrow()
        expect(s.decision).toBeUndefined()
        expect(launch).not.toHaveBeenCalled()
    })
    it("interrompe se outra aba mudou o checkpoint durante o diálogo", () => {
        const { s, seats, join, launch, replace, current, answer } = resumed(full)
        join("a", seats[0].hero, seats[0].token)
        s.start()
        replace({ ...current(), revision: current().revision + 1 })
        answer([0])
        expect(launch).not.toHaveBeenCalled()
        expect(s.status).toMatch(/checkpoint mudou/)
    })
    it("recalcula o excedente quando alguém sai com o diálogo aberto", () => {
        const { s, seats, join, launch, answer } = resumed(full)
        join("a", seats[0].hero, seats[0].token)
        join("b", seats[1].hero, seats[1].token)
        s.start()
        const before = s.decision
        expect(before).toMatchObject({ kind: "dismiss" })
        const excess = before!.kind === "dismiss" ? before!.excess : 0
        s["remove"]("b", true)
        answer(Array.from({ length: excess }, (_, i) => i))
        expect(launch).not.toHaveBeenCalled()
        expect(s.decision).toMatchObject({ kind: "dismiss", excess: excess - 1 })
        answer(Array.from({ length: excess - 1 }, (_, i) => i))
        expect(launch).toHaveBeenCalledTimes(1)
    })
})

describe("nova aventura sobre o checkpoint salvo", () => {
    function room() {
        const launch = vi.fn()
        const s = new AdventureSession(launch)
        sessions.push(s)
        vi.spyOn(s, "send").mockImplementation(() => {})
        s.lobby.add("a")
        s.lobby.choose("a", "laherce")
        s.lobby.ready("a", s.lobby.revision, true)
        return { s, launch, discard: vi.fn() }
    }
    it("mant\u00e9m o checkpoint quando algu\u00e9m cancela a prontid\u00e3o com o di\u00e1logo aberto", () => {
        const { s, launch, discard } = room()
        expect(s.startable).toBe(true)
        s.lobby.ready("a", s.lobby.revision, false)
        expect(s.startOver(discard)).toBe("blocked")
        expect(discard).not.toHaveBeenCalled()
        expect(launch).not.toHaveBeenCalled()
        s.lobby.ready("a", s.lobby.revision, true)
        expect(s.startOver(discard)).toBeUndefined()
        expect(discard).toHaveBeenCalledTimes(1)
        expect(launch).toHaveBeenCalledTimes(1)
    })
    it("n\u00e3o inicia quando o descarte falha", () => {
        const { s, launch } = room()
        expect(s.startOver(() => { throw Error("outra aba") })).toBe("failed")
        expect(launch).not.toHaveBeenCalled()
    })
})
