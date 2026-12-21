import { afterEach, describe, expect, it, vi } from "vitest"
import { AdventureRoster, type Save } from "../../src/game/systems/Adventure/Expedition/AdventurePersistence"
import { AdventureSession } from "../../src/game/systems/Adventure/Multiplayer/AdventureSession"
import { messages } from "../../src/game/systems/Adventure/Multiplayer/AdventureLobby"
import { companions } from "../../src/game/systems/Adventure/Party/AdventureRecruitment"
import { capacity } from "../../src/game/systems/Adventure/Party/PartyLimits"
import type { Pilot } from "../../src/game/systems/Adventure/AdventureTypes"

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
    return { s, seats, launch, choose, join, replace, busyTo, current: () => save }
}

describe("decisões do anfitrião no lobby", () => {
    it("atende os pedidos sem credencial em ordem e recusa os negados", () => {
        const { s, seats, choose, join, busyTo } = resumed()
        join("a")
        join("b")
        choose("a", seats[0].hero)
        choose("b", seats[1].hero)
        expect(s.decision).toMatchObject({ kind: "authorize", id: "a", slot: 2, hero: seats[0].hero })
        s.decide(true)
        expect(s.lobby.find("a")?.hero).toBe(seats[0].hero)
        expect(s.decision).toMatchObject({ kind: "authorize", id: "b", hero: seats[1].hero })
        s.decide(false)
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
        expect(s.decision).toBeDefined()
        s["remove"]("a", true)
        expect(s.decision).toBeUndefined()
        s.decide(true)
        expect(s.lobby.find("a")).toBeUndefined()
    })
    it("não entrega um herói tomado por outro jogador enquanto o diálogo estava aberto", () => {
        const { s, seats, choose, join, busyTo } = resumed()
        join("a")
        join("b")
        choose("a", seats[0].hero)
        choose("b", seats[0].hero, seats[0].token)
        expect(s.lobby.find("b")?.hero).toBe(seats[0].hero)
        s.decide(true)
        expect(s.lobby.find("a")?.hero).toBeUndefined()
        expect(s.lobby.find("b")?.hero).toBe(seats[0].hero)
        expect(busyTo("a")).toBe(1)
    })
    it("um novo pedido do mesmo jogador substitui o pendente", () => {
        const { s, seats, choose, join } = resumed()
        join("a")
        choose("a", seats[0].hero)
        choose("a", seats[1].hero)
        expect(s.decision).toMatchObject({ id: "a", hero: seats[1].hero })
        s.decide(true)
        expect(s.lobby.find("a")?.hero).toBe(seats[1].hero)
        expect(s.decision).toBeUndefined()
    })
    it("não autoriza se a expedição retomada mudou enquanto o diálogo estava aberto", () => {
        const { s, seats, choose, join, busyTo, current } = resumed()
        join("a")
        choose("a", seats[0].hero)
        s.roster = new AdventureRoster(structuredClone(current()))
        s.decide(true)
        expect(s.lobby.find("a")?.hero).toBeUndefined()
        expect(busyTo("a")).toBe(1)
    })
    it("não autoriza depois que a tentativa começou", () => {
        const { s, seats, choose, join } = resumed()
        join("a")
        choose("a", seats[0].hero)
        s.lobby.attempt = "started"
        s.decide(true)
        expect(s.lobby.find("a")?.hero).toBeUndefined()
    })
})

describe("dispensa de companheiros ao reunir o grupo", () => {
    const full = capacity - 1
    it("exige exatamente o excedente e só então inicia", () => {
        const { s, seats, join, launch, current } = resumed(full)
        join("a", seats[0].hero, seats[0].token)
        const excess = full + s.lobby.members.length - capacity
        s.start()
        expect(s.decision).toEqual({ kind: "dismiss", excess, members: current().members.map(({ name, serial }) => ({ name, serial })) })
        expect(launch).not.toHaveBeenCalled()
        s.decide([])
        expect(s.decision).toMatchObject({ kind: "dismiss", excess })
        s.decide(Array.from({ length: excess + 1 }, (_, i) => i))
        expect(s.decision).toMatchObject({ kind: "dismiss", excess })
        s.decide([0, 0])
        expect(launch).not.toHaveBeenCalled()
        s.decide(Array.from({ length: excess }, (_, i) => i))
        expect(s.decision).toBeUndefined()
        expect(launch).toHaveBeenCalledTimes(1)
        expect(s.roster.saved?.members).toHaveLength(full - excess)
        expect(s.roster.dismissed.map((i) => i.id)).toEqual(
            current()
                .members.slice(0, excess)
                .reverse()
                .flatMap((m) => m.equipped!.map((i) => i.id)),
        )
    })
    it("cancelar não inicia nem lança", () => {
        const { s, seats, join, launch } = resumed(full)
        join("a", seats[0].hero, seats[0].token)
        s.start()
        expect(() => s.decide(undefined)).not.toThrow()
        expect(s.decision).toBeUndefined()
        expect(launch).not.toHaveBeenCalled()
    })
    it("interrompe se outra aba mudou o checkpoint durante o diálogo", () => {
        const { s, seats, join, launch, replace, current } = resumed(full)
        join("a", seats[0].hero, seats[0].token)
        s.start()
        replace({ ...current(), revision: current().revision + 1 })
        s.decide([0])
        expect(launch).not.toHaveBeenCalled()
        expect(s.status).toMatch(/checkpoint mudou/)
    })
    it("recalcula o excedente quando alguém sai com o diálogo aberto", () => {
        const { s, seats, join, launch } = resumed(full)
        join("a", seats[0].hero, seats[0].token)
        join("b", seats[1].hero, seats[1].token)
        s.start()
        const before = s.decision
        expect(before).toMatchObject({ kind: "dismiss" })
        const excess = before!.kind === "dismiss" ? before!.excess : 0
        s["remove"]("b", true)
        s.decide(Array.from({ length: excess }, (_, i) => i))
        expect(launch).not.toHaveBeenCalled()
        expect(s.decision).toMatchObject({ kind: "dismiss", excess: excess - 1 })
        s.decide(Array.from({ length: excess - 1 }, (_, i) => i))
        expect(launch).toHaveBeenCalledTimes(1)
    })
})
