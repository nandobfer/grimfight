import { afterEach, describe, expect, it, vi } from "vitest"
import { AdventureLobby, messages, seatHero, sharedHeroes, sharedPreview } from "../../src/game/systems/Adventure/Multiplayer/AdventureLobby"
import { readLobby } from "../../src/game/systems/Adventure/Multiplayer/AdventureProtocol"
import { AdventureSession } from "../../src/game/systems/Adventure/Multiplayer/AdventureSession"
import { AdventureRoster, validate, type Save } from "../../src/game/systems/Adventure/Expedition/AdventurePersistence"
import { lobbyView, type LobbySnapshot } from "../../src/game/systems/Adventure/Lobby/AdventureLobbyView"
import { candidates, companions, draw, recruitable } from "../../src/game/systems/Adventure/Party/AdventureRecruitment"
import { capacity, humanLimit } from "../../src/game/systems/Adventure/Party/PartyLimits"
import { pilots, pioneers } from "../../src/game/systems/Adventure/AdventureTypes"
import type { Catalog } from "../../src/game/systems/Adventure/Economy/AdventureLoot"

// Trait lists stand in for the registry (which loads Phaser); checkpoints without gear never read the item catalog.
const memberships = [
    { name: "Colossi", comp: ["maximus", "grok", "frank", "ymir"] },
    { name: "Sniper", comp: ["laherce", "nala", "reno", "freud"] },
]
const catalog = { components: () => [], completed: () => [], artifacts: () => [], recipe: () => undefined } as unknown as Catalog

const guest = (n: number) => n.toString(16).padStart(24, "0")
const config = { floor: 1, seed: 7, size: "medium", theme: "dark-dungeon" } as const
const sessions: AdventureSession[] = []
afterEach(() => {
    for (const s of sessions.splice(0)) s.close()
})
function snapshot(lobby: AdventureLobby, patch: Partial<LobbySnapshot> = {}): LobbySnapshot {
    return { id: "host", host: true, code: "", busy: false, status: "", deadline: 0, now: 0, joining: false, online: true, needsAlly: false, lobby, ...patch }
}
function solo() {
    const launch = vi.fn()
    const s = new AdventureSession(launch)
    sessions.push(s)
    return { s, launch }
}

describe("NPCs no lobby: regras", () => {
    it("ocupa qualquer lugar livre, até completar o grupo no solo", () => {
        const l = new AdventureLobby()
        expect(l.setNpc(3, "megumin")).toBeUndefined()
        expect(l.setNpc(2, "laherce")).toBeUndefined()
        expect(l.setNpc(4, "grok")).toBeUndefined()
        expect(l.npcs.map((n) => n.slot)).toEqual([2, 3, 4])
        expect(l.freeSlot).toBeUndefined()
        expect(l.canStart).toBe(true)
    })
    it("troca mantém o lugar e remover libera lugar e herói", () => {
        const l = new AdventureLobby()
        l.setNpc(2, "megumin")
        expect(l.setNpc(2, "laherce")).toBeUndefined()
        expect(l.npcs).toEqual([{ slot: 2, hero: "laherce" }])
        expect(l.setNpc(2, "laherce")).toBeUndefined()
        expect(l.removeNpc(2)).toBe(true)
        expect(l.npcs).toEqual([])
        expect(l.taken("laherce")).toBe(false)
        expect(l.removeNpc(2)).toBe(false)
    })
    it("recusa heróis inválidos, lugares inexistentes, do anfitrião e de jogadores", () => {
        const l = new AdventureLobby()
        l.add(guest(1))
        expect(l.setNpc(2, "laherce")).toBe(messages.full)
        expect(l.setNpc(1, "laherce")).toBe(messages.full)
        expect(l.setNpc(0, "laherce")).toBe(messages.full)
        expect(l.setNpc(humanLimit + 1, "laherce")).toBe(messages.full)
        expect(l.setNpc(3, "skeleton" as never)).toBe(messages.busy)
        l.find(guest(1))!.online = false
        // A player reconnecting keeps the seat.
        expect(l.setNpc(2, "laherce")).toBe(messages.full)
    })
    it("um herói só pertence a um integrante, humano ou NPC", () => {
        const l = new AdventureLobby()
        expect(l.setNpc(2, "maximus")).toBe(messages.busy)
        l.setNpc(2, "megumin")
        expect(l.setNpc(3, "megumin")).toBe(messages.busy)
        expect(l.choose("host", "megumin")).toBe(messages.busy)
        l.add(guest(1))
        expect(l.find(guest(1))!.slot).toBe(3)
        expect(l.choose(guest(1), "megumin")).toBe(messages.busy)
        l.choose(guest(1), "vania")
        expect(l.setNpc(4, "vania")).toBe(messages.busy)
    })
    it("convidados entram na primeira vaga livre e o grupo cheio recusa", () => {
        const l = new AdventureLobby()
        l.setNpc(2, "megumin")
        l.setNpc(4, "grok")
        expect(l.add(guest(1))).toBeUndefined()
        expect(l.find(guest(1))!.slot).toBe(3)
        expect(l.add(guest(2))).toBe(messages.full)
        expect(messages.full).toContain("Grupo cheio")
        l.removeNpc(4)
        expect(l.add(guest(2))).toBeUndefined()
        expect(l.find(guest(2))!.slot).toBe(4)
    })
    it("NPCs não bloqueiam nem mudam a prontidão dos convidados", () => {
        const l = new AdventureLobby()
        l.add(guest(1))
        l.choose(guest(1), "laherce")
        l.ready(guest(1), l.revision, true)
        l.setNpc(3, "megumin")
        l.setNpc(3, "grok")
        l.removeNpc(3)
        l.setNpc(4, "vania")
        expect(l.find(guest(1))!.ready).toBe(true)
        expect(l.canStart).toBe(true)
        l.ready(guest(1), l.revision, false)
        expect(l.canStart).toBe(false)
    })
    it("depois do início ou numa retomada nada muda", () => {
        const l = new AdventureLobby()
        l.attempt = "A".repeat(16)
        expect(l.setNpc(2, "megumin")).toBe(messages.started)
        const r = new AdventureLobby()
        r.expedition = "A".repeat(32)
        expect(r.setNpc(2, "megumin")).toBe(messages.full)
    })
})

describe("NPCs no lobby: protocolo", () => {
    function room() {
        const l = new AdventureLobby()
        l.add(guest(1))
        l.setNpc(3, "megumin")
        return JSON.parse(JSON.stringify(l)) as AdventureLobby
    }
    it("reconstrói os NPCs recebidos", () => {
        expect(readLobby(room(), "", guest(1))?.npcs).toEqual([{ slot: 3, hero: "megumin" }])
    })
    it("rejeita NPCs duplicados, em lugar inválido ou além da capacidade", () => {
        const base = room()
        expect(readLobby({ ...base, npcs: undefined }, "", guest(1))).toBeUndefined()
        expect(readLobby({ ...base, npcs: [{ slot: 2, hero: "grok" }] }, "", guest(1))).toBeUndefined()
        expect(readLobby({ ...base, npcs: [{ slot: 1, hero: "grok" }] }, "", guest(1))).toBeUndefined()
        expect(readLobby({ ...base, npcs: [{ slot: 3, hero: "maximus" }] }, "", guest(1))).toBeUndefined()
        expect(readLobby({ ...base, npcs: [{ slot: 3, hero: "grok" }, { slot: 3, hero: "vania" }] }, "", guest(1))).toBeUndefined()
        expect(readLobby({ ...base, npcs: [{ slot: 3, hero: "grok" }, { slot: 4, hero: "grok" }] }, "", guest(1))).toBeUndefined()
        expect(
            readLobby({ ...base, npcs: [{ slot: 3, hero: "grok" }, { slot: 4, hero: "vania" }, { slot: 5, hero: "yue" }] }, "", guest(1)),
        ).toBeUndefined()
        expect(readLobby({ ...base, npcs: [{ slot: 3, hero: "nope" }] } as never, "", guest(1))).toBeUndefined()
    })
})

describe("NPCs no lobby: sessão", () => {
    it("só o solo ou o anfitrião de nova aventura edita NPCs", () => {
        const { s } = solo()
        s.setNpc(2, "megumin")
        expect(s.lobby.npcs).toEqual([{ slot: 2, hero: "megumin" }])
        const g = solo().s
        g.id = guest(1)
        g.setNpc(2, "megumin")
        g.removeNpc(2)
        expect(g.lobby.npcs).toEqual([])
    })
    it("publica cada mudança para os convidados", () => {
        const { s } = solo()
        const send = vi.spyOn(s, "send")
        s.setNpc(2, "megumin")
        s.setNpc(2, "laherce")
        s.removeNpc(2)
        expect(send.mock.calls.filter(([kind]) => kind === "lobby")).toHaveLength(3)
    })
    it("leva a formação inicial ao lançar a aventura solo", () => {
        const { s, launch } = solo()
        s.setNpc(4, "grok")
        s.setNpc(2, "megumin")
        s.start()
        const roster = launch.mock.calls[0][0].roster as AdventureRoster
        expect(roster.lineup).toEqual(["megumin", "grok"])
        expect(roster.saved).toBeUndefined()
    })
    it("a retomada ignora as escolhas transitórias da nova aventura", () => {
        const roster = new AdventureRoster()
        roster.seat("maximus")
        const save = roster.snapshot({ ...config, floor: 2 }, [{ name: "grok", owner: "maximus", serial: 1 }])
        const launch = vi.fn()
        const s = new AdventureSession(launch, () => structuredClone(save))
        sessions.push(s)
        s.setNpc(2, "megumin")
        s.resume(structuredClone(save), true)
        expect(s.lobby.npcs).toEqual([])
        const launched = launch.mock.calls[0][0].roster as AdventureRoster
        expect(launched.lineup).toEqual([])
        expect(launched.saved?.members.map((m) => m.name)).toEqual(["grok"])
    })
})

describe("NPCs no lobby: visão", () => {
    it("solo vê Adicionar NPC em todo lugar livre e controles no NPC", () => {
        const l = new AdventureLobby()
        l.setNpc(3, "megumin")
        const v = lobbyView(snapshot(l))
        expect(v.managesNpcs).toBe(true)
        expect(v.members).toBe(2)
        expect(v.seats[1]).toMatchObject({ empty: true, addNpc: true })
        expect(v.seats[2]).toMatchObject({ npc: true, hero: "megumin", state: "Pronto", editable: true })
        expect(v.seats[3]).toMatchObject({ empty: true, addNpc: true })
    })
    it("convidado vê os NPCs sem poder editá-los", () => {
        const l = new AdventureLobby()
        l.add(guest(1))
        l.setNpc(3, "megumin")
        const v = lobbyView(snapshot(l, { id: guest(1), host: false }))
        expect(v.managesNpcs).toBe(false)
        expect(v.seats[2]).toMatchObject({ npc: true, editable: false })
        expect(v.seats[3]).toMatchObject({ empty: true, addNpc: false })
        expect(v.heroState("megumin")).toMatchObject({ reservedBy: 3, npc: true, unavailable: true })
    })
    it("retomada e conexão em andamento não oferecem NPCs", () => {
        const roster = new AdventureRoster()
        roster.seat("maximus")
        const saved = roster.snapshot(config, [])
        expect(lobbyView(snapshot(new AdventureLobby(), { saved })).managesNpcs).toBe(false)
        expect(lobbyView(snapshot(new AdventureLobby(), { busy: true })).managesNpcs).toBe(false)
    })
    it("as reservas seguem o lugar em edição", () => {
        const l = new AdventureLobby()
        l.setNpc(2, "megumin")
        l.setNpc(3, "laherce")
        const v = lobbyView(snapshot(l))
        expect(v.heroState("megumin", 2)).toMatchObject({ mine: true, unavailable: false })
        expect(v.heroState("laherce", 2)).toMatchObject({ reservedBy: 3, npc: true, unavailable: true })
        expect(v.heroState("maximus", 2)).toMatchObject({ reservedBy: 1, unavailable: true })
        expect(v.heroState("maximus", 2).npc).toBeUndefined()
        expect(v.heroState("maximus")).toMatchObject({ mine: true, unavailable: false })
        expect(v.heroState("megumin")).toMatchObject({ reservedBy: 2, npc: true, unavailable: true })
    })
})

describe("NPCs no lobby: catálogo e persistência", () => {
    it("todo herói jogável pode ser NPC, inclusive os pioneiros", () => {
        for (const hero of pilots) expect(companions).toContain(hero)
        for (const hero of pioneers) expect(recruitable as readonly string[]).not.toContain(hero)
    })
    it("o recrutamento sorteia exatamente como antes", () => {
        expect(companions.slice(0, recruitable.length)).toEqual(recruitable)
        for (const c of candidates(["maximus", "laherce"], memberships)) expect(recruitable as readonly string[]).toContain(c.name)
        const humans = ["maximus"]
        for (let round = 0; round < 8; round++) {
            const name = draw({ ...config, seed: round * 13 }, humans, [], memberships, round)
            expect(recruitable as readonly string[]).toContain(name)
        }
    })
    it("checkpoints aceitam companheiros pioneiros e repetidos", () => {
        const roster = new AdventureRoster()
        roster.seat("vania")
        const members: Save["members"] = [
            { name: "maximus", owner: "vania", serial: 1 },
            { name: "laherce", owner: "vania", serial: 2 },
            { name: "megumin", owner: "vania", serial: 3 },
            { name: "grok", owner: "vania", serial: 4 },
            { name: "grok", owner: "vania", serial: 5 },
        ]
        expect(() => validate(roster.snapshot(config, members), catalog)).not.toThrow()
    })
})

describe("NPCs no lobby: prévia com trait comum", () => {
    it("sozinho, ligar a prévia mantém a formação: o lançamento solo usa o herói escolhido", () => {
        const l = new AdventureLobby()
        expect(l.setNpc(3, sharedHeroes[0])).toBeUndefined()
        l.shared = true
        l.configure(l.config.size, l.seed)
        expect(sharedPreview(l)).toBe(false)
        expect(seatHero(sharedPreview(l), l.find("host")!)).toBe(l.find("host")!.hero)
        expect(l.npcs).toEqual([{ slot: 3, hero: sharedHeroes[0] }])
        expect(l.setNpc(4, sharedHeroes[1])).toBeUndefined()
        expect(lobbyView(snapshot(l)).heroState(sharedHeroes[2], 4).unavailable).toBe(false)
    })
    it("com companhia, o NPC não usa o herói que uma vaga humana recebe na prévia", () => {
        const l = new AdventureLobby()
        l.shared = true
        l.add(guest(1))
        // J1 fights as sharedHeroes[0] whatever the host picked.
        expect(l.find("host")!.hero).not.toBe(sharedHeroes[0])
        expect(l.setNpc(3, sharedHeroes[0])).toBe(messages.busy)
        expect(l.setNpc(3, "grok")).toBeUndefined()
        const v = lobbyView(snapshot(l))
        expect(v.heroState(sharedHeroes[0], 3)).toMatchObject({ reservedBy: 1, unavailable: true })
    })
    it("a entrada de um convidado com a prévia ligada revalida os NPCs escolhidos", () => {
        const l = new AdventureLobby()
        l.setNpc(3, sharedHeroes[1])
        l.setNpc(4, "grok")
        l.shared = true
        l.configure(l.config.size, l.seed)
        expect(l.npcs.map((n) => n.hero)).toEqual([sharedHeroes[1], "grok"])
        l.add(guest(1))
        expect(l.find(guest(1))!.slot).toBe(2)
        expect(l.npcs).toEqual([{ slot: 4, hero: "grok" }])
    })
    it("com convidado presente, ligar a prévia revalida os NPCs", () => {
        const l = new AdventureLobby()
        l.add(guest(1))
        l.setNpc(3, sharedHeroes[0])
        l.shared = true
        l.configure(l.config.size, l.seed)
        expect(l.npcs).toEqual([])
    })
    it("o protocolo recusa NPC com o herói de uma vaga humana da prévia", () => {
        const l = new AdventureLobby()
        l.shared = true
        l.add(guest(1))
        l.setNpc(3, "grok")
        const base = JSON.parse(JSON.stringify(l)) as AdventureLobby
        expect(readLobby(base, "", guest(1))?.npcs).toEqual([{ slot: 3, hero: "grok" }])
        expect(readLobby({ ...base, npcs: [{ slot: 3, hero: sharedHeroes[1] }] }, "", guest(1))).toBeUndefined()
    })
})

describe("NPCs no lobby: companheiros salvos na retomada", () => {
    function resumed() {
        const roster = new AdventureRoster()
        roster.seat("maximus")
        const save = roster.snapshot({ ...config, floor: 2 }, [
            { name: "grok", owner: "maximus", serial: 1 },
            { name: "grok", owner: "maximus", serial: 2 },
        ])
        const s = new AdventureSession(vi.fn(), () => structuredClone(save))
        sessions.push(s)
        vi.spyOn(s, "connect").mockImplementation(() => {})
        s.resume(structuredClone(save), false)
        return s
    }
    it("o anfitrião publica o resumo e o convidado o vê sem o checkpoint", () => {
        const s = resumed()
        s.lobby.add(guest(1))
        expect(s.lobby.companions).toEqual(["grok", "grok"])
        const received = readLobby(JSON.parse(JSON.stringify(s.lobby)), "", guest(1))!
        expect(received.companions).toEqual(["grok", "grok"])
        const v = lobbyView(snapshot(received, { id: guest(1), host: false }))
        expect(v.savedCompanions.map((c) => c.hero)).toEqual(["grok", "grok"])
        expect(v.managesNpcs).toBe(false)
        expect(v.seats.every((seat) => !seat.npc)).toBe(true)
    })
    it("o protocolo recusa resumo inválido ou fora de uma retomada", () => {
        const s = resumed()
        s.lobby.add(guest(1))
        const base = JSON.parse(JSON.stringify(s.lobby)) as AdventureLobby
        expect(readLobby({ ...base, companions: undefined } as never, "", guest(1))).toBeUndefined()
        expect(readLobby({ ...base, companions: ["skeleton"] } as never, "", guest(1))).toBeUndefined()
        expect(readLobby({ ...base, companions: Array(capacity).fill("grok") }, "", guest(1))).toBeUndefined()
        expect(readLobby({ ...base, expedition: undefined }, "", guest(1))).toBeUndefined()
    })
    it("uma nova aventura não leva resumo de companheiros", () => {
        const l = new AdventureLobby()
        l.add(guest(1))
        expect(readLobby(JSON.parse(JSON.stringify(l)), "", guest(1))?.companions).toEqual([])
    })
})
