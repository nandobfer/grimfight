import { describe, expect, it } from "vitest"
import { AdventureLobby, messages } from "../../src/game/systems/Adventure/Multiplayer/AdventureLobby"
import { AdventureRoster, type Save } from "../../src/game/systems/Adventure/Expedition/AdventurePersistence"
import {
    allyText,
    fallenText,
    lobbyView,
    offlineNotice,
    seedHint,
    sharedText,
    type LobbySnapshot,
} from "../../src/game/systems/Adventure/Lobby/AdventureLobbyView"
import { humanLimit } from "../../src/game/systems/Adventure/Party/PartyLimits"

const config = { floor: 3, seed: 42, size: "medium", theme: "dark-dungeon" } as const
function save(fallen = false): Save {
    const roster = new AdventureRoster()
    roster.seat("maximus")
    roster.seat("laherce")
    const s = roster.snapshot(config, [{ name: "grok", owner: "maximus", serial: 1 }])
    if (fallen) s.floor = { actors: [{ id: "maximus", active: false, health: 0 }] } as unknown as Save["floor"]
    return s
}
function snapshot(patch: Partial<LobbySnapshot> = {}, lobby = new AdventureLobby()): LobbySnapshot {
    return {
        id: "host",
        host: true,
        code: "",
        busy: false,
        status: "",
        deadline: 0,
        now: 0,
        joining: false,
        online: true,
        needsAlly: false,
        lobby,
        ...patch,
    }
}
function room(...guests: { id: string; hero?: "laherce" | "megumin"; ready?: boolean; online?: boolean }[]) {
    const lobby = new AdventureLobby()
    for (const g of guests) {
        lobby.add(g.id)
        if (g.hero) lobby.choose(g.id, g.hero)
        const m = lobby.find(g.id)!
        m.ready = !!g.ready
        m.online = g.online ?? true
    }
    return lobby
}

describe("visão do lobby", () => {
    it("solo sem checkpoint: herói padrão, configuração editável e Iniciar aventura", () => {
        const v = lobbyView(snapshot())
        expect(v.role).toBe("solo")
        expect(v.you?.hero).toBe("maximus")
        expect(v.config.editable).toBe(true)
        expect(v.invite).toEqual({ kind: "create", enabled: true })
        expect(v.primary).toMatchObject({ kind: "start", label: "Iniciar aventura", enabled: true })
        expect(v.checkpoint).toBeUndefined()
        expect(v.seats).toHaveLength(humanLimit)
        expect(v.seats[0]).toMatchObject({ empty: false, you: true, host: true, state: "Anfitrião" })
        expect(v.seats.slice(1).every((s) => s.empty && "text" in s && !/J\d/.test(s.text))).toBe(true)
    })
    it("checkpoint: card com dados, Nova aventura e motivos de bloqueio", () => {
        const v = lobbyView(snapshot({ checkpoint: save() }))
        expect(v.primary.label).toBe("Nova aventura")
        expect(v.checkpoint).toMatchObject({ kind: "save", hero: "maximus", floor: config.floor, fallen: false, solo: { enabled: true }, gather: { enabled: true } })
        if (v.checkpoint?.kind !== "save") throw Error()
        expect(v.checkpoint.heroes.map((h) => h.name)).toEqual(["Maximus", "Laherce"])
        expect(v.checkpoint.companions).toEqual(["Grok"])
        const fallen = lobbyView(snapshot({ checkpoint: save(true), online: false }))
        expect(fallen.checkpoint).toMatchObject({ fallen: true, solo: { enabled: false, reason: fallenText }, gather: { enabled: false, reason: offlineNotice } })
        if (fallen.checkpoint?.kind !== "save") throw Error()
        expect(fallen.checkpoint.heroes[0].fallen).toBe(true)
        expect(lobbyView(snapshot({ checkpoint: "invalid" })).checkpoint?.kind).toBe("invalid")
        expect(lobbyView(snapshot({ checkpoint: "invalid" })).primary.label).toBe("Nova aventura")
        expect(lobbyView(snapshot({ checkpoint: save(), code: "ABCDEF0123456789" })).checkpoint).toBeUndefined()
    })
    it("anfitrião com sala: lugares, estados, coroa e quem falta", () => {
        const lobby = room({ id: "a", hero: "laherce", ready: true }, { id: "b", hero: "megumin" }, { id: "c" })
        const v = lobbyView(snapshot({ code: "ABCDEF0123456789" }, lobby))
        expect(v.role).toBe("host")
        expect(v.invite).toEqual({ kind: "room", code: "ABCDEF0123456789" })
        expect(v.seats.map((s) => (s.empty ? "vazio" : s.state))).toEqual(["Anfitrião", "Pronto", "Aguardando", "Escolhendo"])
        expect(v.seats[0]).toMatchObject({ host: true })
        expect(v.primary.enabled).toBe(false)
        expect(v.primary.hint).toMatch(/J4/)
        lobby.choose("c", "vania")
        expect(lobbyView(snapshot({ code: "X" }, lobby)).primary.hint).toMatch(/J3, J4/)
        lobby.find("b")!.online = false
        expect(lobbyView(snapshot({ code: "X" }, lobby)).primary.hint).toMatch(/J3 está reconectando/)
        expect(lobbyView(snapshot({ code: "X" }, lobby)).seats[2]).toMatchObject({ state: "Reconectando" })
    })
    it("convidado: configuração só leitura, prontidão e dicas", () => {
        const lobby = room({ id: "g" })
        const guest = (patch: Partial<LobbySnapshot> = {}) => lobbyView(snapshot({ id: "g", host: false, ...patch }, lobby))
        let v = guest()
        expect(v.role).toBe("guest")
        expect(v.roleLabel).toMatch(/J2/)
        expect(v.config).toMatchObject({ editable: false, source: "Definida pelo anfitrião" })
        expect(v.invite.kind).toBe("none")
        expect(v.primary).toMatchObject({ kind: "ready", label: "Estou pronto", enabled: false, hint: "Escolha um herói para ficar pronto." })
        lobby.choose("g", "laherce")
        v = guest()
        expect(v.primary).toMatchObject({ label: "Estou pronto", enabled: true })
        lobby.find("g")!.ready = true
        expect(guest().primary).toMatchObject({ label: "Cancelar prontidão", hint: "Aguardando o anfitrião iniciar." })
        expect(guest().heroState("maximus")).toMatchObject({ reservedBy: 1, unavailable: true })
        expect(guest().heroState("laherce")).toMatchObject({ mine: true, unavailable: false })
        expect(guest({ deadline: 10500, now: 1000 }).notices.find((n) => n.key === "reconnect")?.text).toMatch(/10 s/)
    })
    it("entrando na sala: sem lugares nomeados nem ações", () => {
        for (const v of [
            lobbyView(snapshot({ busy: true, joining: true })),
            lobbyView(snapshot({ id: "g", host: false, busy: true })),
        ]) {
            expect(v.role).toBe("joining")
            expect(v.seats.every((s) => s.empty)).toBe(true)
            expect(v.primary).toMatchObject({ enabled: false, hint: "Entrando na sala…" })
            expect(v.invite.kind).toBe("none")
            expect(v.heroState("laherce").unavailable).toBe(true)
        }
        expect(lobbyView(snapshot({ busy: true })).role).toBe("creating")
    })
    it("offline: aviso de só solo e convite bloqueado, solo segue", () => {
        const v = lobbyView(snapshot({ online: false }))
        expect(v.notices).toContainEqual({ key: "offline", severity: "warning", text: offlineNotice })
        expect(v.invite).toEqual({ kind: "create", enabled: false, reason: offlineNotice })
        expect(v.primary.enabled).toBe(true)
    })
    it("retomada: herói do anfitrião travado e configuração do save", () => {
        const saved = save()
        const v = lobbyView(snapshot({ saved, checkpoint: saved, code: "X" }))
        expect(v.heroLocked).toBe("maximus")
        expect(v.config).toMatchObject({ editable: false, source: "Definida pela expedição salva" })
        expect(v.primary.label).toBe("Iniciar aventura")
        const ally = lobbyView(snapshot({ saved, checkpoint: saved, code: "X", needsAlly: true }))
        expect(ally.primary).toMatchObject({ enabled: false })
        expect(ally.notices.map((n) => n.text)).toContain(allyText)
    })
    it("seed inválida, prévia compartilhada e gravidade do status", () => {
        const lobby = new AdventureLobby()
        lobby.configure("medium", "abc")
        const v = lobbyView(snapshot({}, lobby))
        expect(v.primary.enabled).toBe(false)
        expect(v.notices).toContainEqual({ key: "seed", severity: "error", text: seedHint })
        lobby.shared = true
        expect(lobbyView(snapshot({}, lobby)).notices.map((n) => n.text)).toContain(sharedText)
        expect(sharedText).not.toContain("Megumin")
        expect(sharedText).toContain("Megamin")
        expect(lobbyView(snapshot({ status: messages.started })).notices[0].severity).toBe("error")
        expect(lobbyView(snapshot({ status: messages.busy })).notices[0].severity).toBe("warning")
        expect(lobbyView(snapshot({ status: "Conectando…" })).notices[0].severity).toBe("info")
    })
    it("uma decisão pendente bloqueia o início", () => {
        const v = lobbyView(snapshot({ decision: { kind: "authorize", id: "a", slot: 2, hero: "laherce" } }))
        expect(v.primary.enabled).toBe(false)
    })
})
