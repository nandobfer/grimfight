import { AdventureLobby, invite, messages, nonce, reservedMs } from "./AdventureLobby"
import { WebRtcTransport, type Packet, type Recipients } from "./WebRtcTransport"
import type { Pilot, Launch } from "../AdventureTypes"
import { readLobby } from "./AdventureProtocol"
import { AdventureRoster, heroFallen, type Save } from "../Expedition/AdventurePersistence"
import { pilots } from "../AdventureTypes"
import { floorBossPlan } from "../Expedition/AdventureBossPlan"
import { capacity } from '../Party/PartyLimits'
import { gameStorage } from '../../../../platform/gameStorage'
import type { NavigationCue } from "../../Audio/NavigationSounds"

// Host decisions shown as game dialogs. Each answer names the request it answers (ticket) and revalidates the lobby, since it may change while the dialog is open.
export type SessionDecision =
    | { kind: "authorize"; ticket: number; id: string; slot: number; hero: Pilot }
    | { kind: "dismiss"; ticket: number; members: { name: string; serial: number }[]; excess: number }
export const fallenMessage = "Seu herói está caído. Reúna o grupo com um herói vivo para reanimá-lo."
type Authorization = { ticket: number; id: string; hero: Pilot; saved: Save }
type Dismissal = { ticket: number; members: { name: string; serial: number }[]; excess: number }

export class AdventureSession {
    static fallen(save: Save, hero = save.seats[0].hero) {
        return heroFallen(save, hero)
    }
    get needsAlly() {
        const save = this.roster.saved
        return !!save && this.lobby.members.every((m) => !m.hero || AdventureSession.fallen(save, m.hero))
    }
    lobby = new AdventureLobby()
    roster = new AdventureRoster()
    private current(expected: Save) {
        try {
            const saved = this.readCheckpoint?.()
            if (saved && saved.id === expected.id && saved.revision === expected.revision) return structuredClone(saved)
        } catch {
            // Unavailable or invalid storage also prevents resuming an old snapshot.
        }
        this.stop("O checkpoint mudou ou está indisponível. Confira a expedição antes de continuar.")
    }
    resume(expected: Save, solo: boolean) {
        if (!this.host || this.net || this.active) return
        const save = this.current(expected)
        if (!save) return
        this.roster = new AdventureRoster(save)
        this.lobby.expedition = save.id
        this.lobby.config = { ...save.config }
        this.lobby.seed = String(save.config.seed)
        this.lobby.shared = false
        // The saved companions come back from the checkpoint; NPCs picked for a new adventure do not.
        this.lobby.npcs = []
        this.lobby.companions = save.members.map((m) => m.name)
        this.restoring = true
        try { this.choose(save.seats[0].hero) } finally { this.restoring = false }
        if (solo) this.start()
        else this.connect()
    }
    id = "host"
    code = ""
    status = ""
    busy = false
    deadline = 0
    active = false
    suspended = false
    net?: WebRtcTransport
    private restoring = false
    changed: (feedback?: NavigationCue | "silent") => void = () => {}
    exit = (_message: string) => {}
    onPacket = (_id: string, _msg: Packet, _fast: boolean) => {}
    private timers = new Map<string, ReturnType<typeof setTimeout>>()
    private loadingTimeout?: ReturnType<typeof setTimeout>
    private retry?: ReturnType<typeof setInterval>
    private loaded = new Map<string, string>()
    private started = false
    private accepted = false
    private authorizations: Authorization[] = []
    private dismissal?: Dismissal
    private tickets = 0
    get decision(): SessionDecision | undefined {
        const request = this.authorizations[0]
        if (request)
            return { kind: "authorize", ticket: request.ticket, id: request.id, slot: this.lobby.find(request.id)?.slot ?? 0, hero: request.hero }
        if (this.dismissal) return { kind: "dismiss", ...this.dismissal }
    }
    /**
     * Answers the decision identified by `ticket`: a boolean for an authorization, the chosen indices in selection order
     * (or undefined to cancel) for a dismissal. An answer to a request that is no longer the pending one is ignored.
     */
    decide(ticket: number, answer: boolean | number[] | undefined) {
        if (typeof answer === "boolean") this.authorize(ticket, answer)
        else this.dismiss(ticket, answer)
    }
    private dismissalOf(members: Save["members"], excess: number): Dismissal {
        return { ticket: ++this.tickets, members: members.map(({ name, serial }) => ({ name, serial })), excess }
    }
    private authorize(ticket: number, approve: boolean) {
        if (this.authorizations[0]?.ticket !== ticket) return
        const { id, hero, saved } = this.authorizations.shift()!
        const member = this.lobby.find(id)
        // lobby.choose refuses a hero taken meanwhile or an attempt already started.
        if (approve && member?.online && this.roster.saved === saved && this.roster.seats.some((p) => p.hero === hero)) {
            const error = this.lobby.choose(id, hero)
            if (error) this.send("error", error, false, id)
            this.update(error ? "uiReject" : "uiConfirm")
            return
        }
        if (member?.online) this.send("error", messages.busy, false, id)
        this.changed("uiReject")
    }
    private dismiss(ticket: number, indices: number[] | undefined) {
        const pending = this.dismissal
        if (!pending || pending.ticket !== ticket) return
        this.dismissal = undefined
        if (!indices || !this.host || !this.lobby.canStart) return this.changed(indices ? "uiReject" : "uiCancel")
        const expected = this.roster.saved
        if (!expected) return this.changed()
        // A different tab can finish the expedition while the dialog is open.
        const saved = this.current(expected)
        if (!saved) return
        if (this.needsAlly) {
            if (!this.net) this.stop(fallenMessage)
            return this.changed()
        }
        const excess = saved.members.length + this.lobby.members.length - capacity
        const chosen = new Set(indices)
        if (
            excess !== pending.excess ||
            chosen.size !== excess ||
            indices.length !== excess ||
            indices.some((i) => !Number.isInteger(i) || !saved.members[i])
        ) {
            // The party changed or the answer is incomplete: ask again with the current numbers.
            if (excess > 0) this.dismissal = this.dismissalOf(saved.members, excess)
            return this.changed()
        }
        // Equipment returns in the order the host chose (the first ones get the free bag slots); removal goes from the end.
        const dismissed = indices.flatMap((i) => saved.members[i].equipped ?? [])
        for (const i of [...chosen].sort((a, b) => b - a)) saved.members.splice(i, 1)
        this.begin(saved, dismissed)
    }
    constructor(
        private launch: (request: Launch) => void,
        private readCheckpoint?: () => Save | undefined,
    ) {}
    get host() {
        return this.id === "host"
    }
    get me() {
        return this.lobby.find(this.id)
    }
    private update(feedback?: NavigationCue) {
        if (this.host) this.send("lobby", this.lobby)
        this.changed(this.restoring ? "silent" : feedback)
    }
    send(kind: string, data: unknown = null, fast = false, to?: string, recipients?:Recipients) {
        this.net?.send(kind, data, this.lobby.attempt, fast, to, recipients)
    }
    connect(input?: string) {
        if (globalThis.navigator?.onLine === false) return
        if (this.busy || this.net) return
        const room = input === undefined ? nonce() : invite(input)
        if (!room) {
            this.status = messages.invalid
            this.changed("uiReject")
            return
        }
        this.busy = true
        this.status = "Conectando…"
        this.changed()
        const net: WebRtcTransport = new WebRtcTransport(room, input === undefined, {
            identity: (id) => {
                this.id = id
            },
            admit: (id) =>
                this.lobby.find(id) ? undefined : this.lobby.attempt ? messages.started : !this.lobby.freeSlot ? messages.full : undefined,
            open: (id) => {
                if (net !== this.net || !this.host) return
                if (id === "host") {
                    this.code = room
                    this.busy = false
                    this.status = ""
                    this.changed()
                    return
                }
                const m = this.lobby.find(id)
                if (m) {
                    clearTimeout(this.timers.get(id))
                    this.timers.delete(id)
                    m.online = true
                } else {
                    const error = this.lobby.add(id)
                    if (error) {
                        this.send("error", error, false, id)
                        net.release(id)
                        return
                    }
                }
                this.update()
                if (this.lobby.attempt) this.send("start", this.lobby, false, id)
            },
            receive: (id, msg, fast) => {
                if (net === this.net) this.receive(id, msg, fast)
            },
            lost: (id) => {
                if (net !== this.net) return
                if (this.host) this.remove(id, false)
                else if (!this.accepted) this.stop(messages.ice)
                else if (!this.deadline) {
                    this.deadline = Date.now() + reservedMs
                    this.changed()
                    this.retry = setInterval(() => {
                        if (Date.now() >= this.deadline) this.stop(messages.expired)
                        else {
                            net.knock()
                            this.changed()
                        }
                    }, 1000)
                }
            },
            error: (message) => {
                if (net === this.net && !this.deadline) this.stop(message)
            },
        })
        this.net = net
        void net.connect()
    }
    private remove(id: string, immediate: boolean) {
        const m = this.lobby.find(id)
        if (!m) return
        if (!immediate && !m.online) return
        clearTimeout(this.timers.get(id))
        this.timers.delete(id)
        m.online = false
        this.authorizations = this.authorizations.filter((r) => r.id !== id)
        if (immediate) {
            this.lobby.members = this.lobby.members.filter((n) => n !== m)
            this.net?.release(id)
        } else
            this.timers.set(
                id,
                setTimeout(() => this.remove(id, true), reservedMs),
            )
        this.loaded.delete(id)
        this.update()
        this.checkLoaded()
    }
    private receive(id: string, msg: Packet, fast: boolean) {
        const { kind, data, attempt } = msg
        if (kind === "leave") {
            if (this.host) this.remove(id, true)
            else this.stop(messages.closed)
            return
        }
        if (!this.host) {
            if (
                kind === "ticket" &&
                Array.isArray(data) &&
                data[0] === this.me?.hero &&
                /^[A-F0-9]{32}$/.test(data[1]) &&
                /^[A-F0-9]{32}$/.test(data[2])
            ) {
                try {
                    gameStorage().setItem(`grimfight:return:${data[2]}:${data[0]}`, data[1])
                } catch {
                    this.status = "Retorno exigirá autorização do anfitrião."
                }
                return
            }
            if (kind === "error" && typeof data === "string" && Object.values(messages).includes(data)) {
                if (data === messages.busy) {
                    const repeated = this.status === data && !this.choosing
                    this.choosing = false
                    this.status = data
                    this.changed(repeated ? "silent" : "uiReject")
                } else this.stop(data)
                return
            }
            if (kind === "lobby" || kind === "start") {
                const l = readLobby(data, attempt, this.id)
                if (!l || (kind === "lobby" && attempt !== this.lobby.attempt)) return
                const previous = this.lobby.attempt
                if (l.find(this.id)?.hero !== this.me?.hero) this.choosing = false
                this.lobby = l
                this.accepted = true
                this.deadline = 0
                clearInterval(this.retry)
                this.busy = false
                this.status = ""
                this.changed(kind === "start" ? "silent" : undefined)
                if (kind === "start") {
                    if (!this.active) this.enter()
                    else if (previous !== attempt) this.onPacket(id, msg, false)
                    else this.reportLoaded()
                }
                return
            }
        }
        if (attempt !== this.lobby.attempt) return
        if(attempt && !fast && kind==="clock-probe" && this.host && this.lobby.find(id)?.online && Number.isFinite(data)){
            this.send("clock-reply",[data,performance.now()],false,id)
            return
        }
        if(attempt && !fast && kind==="clock-reply" && !this.host && Array.isArray(data) &&
            this.probe!==undefined && data[0]===this.probe && Number.isFinite(data[1])){
            // The host timestamp lies between probe send and reply receipt.
            // Adding half the round trip to the midpoint covers either direction of asymmetry.
            this.offsetUncertainty=(performance.now()-this.probe)/2
            this.hostOffset=data[1]-this.probe-this.offsetUncertainty
            this.probe=undefined
            return
        }
        if (this.host) {
            if (!this.lobby.find(id)?.online) return
            if (kind === "choose" && !attempt) {
                const [hero, token] = Array.isArray(data) ? data : [data]
                if (!pilots.includes(hero)) return
                const saved = this.roster.saved
                const seat = this.roster.seats.find((p) => p.hero === hero)
                // Retransmission keeps the ticket and position in the host's queue.
                if (saved && seat && seat.token !== token && !this.lobby.taken(hero, { id }) &&
                    this.authorizations.some(r => r.id === id && r.hero === hero && r.saved === saved)) return
                // A new choice replaces the member's pending authorization.
                const pending = this.authorizations.length
                this.authorizations = this.authorizations.filter((r) => r.id !== id)
                if (saved && (!seat || this.lobby.members.some((m) => m.hero === hero && m.id !== id))) {
                    this.send("error", messages.busy, false, id)
                    if (pending !== this.authorizations.length) this.changed()
                    return
                }
                if (saved && seat!.token !== token && this.lobby.find(id)?.hero !== hero) {
                    this.authorizations.push({ ticket: ++this.tickets, id, hero, saved })
                    this.changed()
                    return
                }
                const error = this.lobby.choose(id, hero)
                if (error) this.send("error", error, false, id)
                else this.update()
                return
            }
            if (kind === "ready" && !attempt && Array.isArray(data)) {
                this.lobby.ready(id, data[0], data[1])
                this.update()
                return
            }
            if (kind === "loaded" && attempt && !this.loaded.has(id) && typeof data === "string" && /^-?\d{1,11}$/.test(data)) {
                this.loaded.set(id, data)
                this.checkLoaded(id)
                return
            }
        }
        if (attempt) this.onPacket(id, msg, fast)
    }
    configure(size: AdventureLobby["config"]["size"], seed: string,theme=this.lobby.config.theme) {
        if (this.host && !this.roster.saved) {
            this.lobby.configure(size, seed,theme)
            this.update()
        }
    }
    private choosing = false
    choose(hero: Pilot) {
        if (this.host) {
            if (this.roster.saved && this.roster.seats[0].hero !== hero) return
            this.status = this.lobby.choose(this.id, hero) ?? ""
            this.update(this.status ? "uiReject" : undefined)
        } else {
            let token: string | null = null
            try {
                if (this.lobby.expedition) token = gameStorage().getItem(`grimfight:return:${this.lobby.expedition}:${hero}`)
            } catch {
                /* manual recovery */
            }
            this.choosing = true
            this.send("choose", [hero, token])
        }
    }
    /** Only who can invite (solo or host of a new adventure) seats, switches or removes NPCs. */
    get managesNpcs() {
        return this.host && !this.roster.saved && !this.lobby.attempt && !this.busy
    }
    setNpc(slot: number, hero: Pilot) {
        if (!this.managesNpcs) return
        this.status = this.lobby.setNpc(slot, hero) ?? ""
        this.update(this.status ? "uiReject" : undefined)
    }
    removeNpc(slot: number) {
        if (this.managesNpcs && this.lobby.removeNpc(slot)) this.update()
    }
    ready() {
        this.send("ready", [this.lobby.revision, !this.me?.ready])
    }
    /** Whether `start` can begin right now (resume checks still run inside it). */
    get startable() {
        return this.host && this.lobby.canStart
    }
    /**
     * Starts a new adventure over the saved checkpoint: `discard` runs only when the room can start right now,
     * so a room that stopped being ready keeps the save. Returns why nothing started.
     */
    startOver(discard: () => void): "blocked" | "failed" | undefined {
        if (!this.startable) return "blocked"
        try {
            discard()
        } catch {
            return "failed"
        }
        this.start()
    }
    start() {
        if (!this.startable) return
        const expected = this.roster.saved
        const saved = expected && this.current(expected)
        if (expected && !saved) return
        if (this.needsAlly) {
            if (!this.net) this.stop(fallenMessage)
            return
        }
        const excess = saved ? saved.members.length + this.lobby.members.length - capacity : 0
        if (saved && excess > 0) {
            this.dismissal = this.dismissalOf(saved.members, excess)
            this.changed()
            return
        }
        this.begin(saved, [])
    }
    private begin(saved: Save | undefined, dismissed: AdventureRoster["dismissed"]) {
        if (saved) {
            this.roster = new AdventureRoster(saved)
            this.roster.dismissed.push(...dismissed)
        } else {
            this.roster = new AdventureRoster()
            this.roster.lineup = this.lobby.npcs.map((n) => n.hero)
        }
        if (!this.lobby.seed) this.lobby.config.seed = crypto.getRandomValues(new Uint32Array(1))[0]
        if (this.lobby.members.length === 1) {
            this.close()
            this.launch({ kind: "adventure", hero: this.me!.hero!, config: this.lobby.config, ...(saved || this.roster.lineup.length ? { roster: this.roster } : {}) })
            return
        }
        this.restart()
        this.enter()
    }
    restart() {
        this.authorizations = []
        this.dismissal = undefined
        if (this.host) {
            for (const m of this.lobby.members) {
                const seat = this.roster.seat(m.hero!)
                if (m.id !== "host") this.send("ticket", [m.hero, seat.token, this.roster.id], false, m.id)
            }
            clearTimeout(this.loadingTimeout)
            this.loadingTimeout = setTimeout(() => {
                this.send("error", messages.ice)
                this.stop(messages.ice)
            }, 90000)
            this.loaded.clear()
            this.started = false
            this.suspended = false
            this.lobby.attempt = nonce()
            const floor = this.roster.saved?.floor
            // Guests only render these actors. Patrol paths stay on the authority.
            this.lobby.materialized = floor && {
                treasure: floor.treasure,
                layout: floor.layout,
                encounters: floor.encounters.map(g => ({ ...g, members: g.members.map(m => ({ ...m, patrol: [] })) })),
            }
            this.lobby.actors = this.lobby.members.map(({ id, slot, hero }) => ({ id, slot, hero }))
            this.lobby.boss = floorBossPlan(this.roster.saved, this.lobby.config)
            this.send("start", this.lobby)
        }
    }
    private enter() {
        this.active = true
        this.launch({ kind: "adventure", hero: this.me!.hero!, config: this.lobby.config, session: this, roster: this.roster })
    }
    spawned(hash: string) {
        this.loaded.set(this.id, hash)
        if (this.host) this.checkLoaded()
        else this.reportLoaded()
    }
    private probe?:number
    private hostOffset?:number
    private offsetUncertainty=0
    get clockUncertaintyMs(){return this.offsetUncertainty}
    private reportLoaded(){
        // Ordered channel: calibrate the two monotonic clocks before the first sync, including reconnects.
        this.hostOffset=undefined
        this.offsetUncertainty=0
        this.probe=performance.now()
        this.send("clock-probe",this.probe)
        this.send("loaded",this.loaded.get(this.id))
    }
    hostAge(sentAt?:number, bound:"estimate"|"upper"="estimate"){
        if(this.hostOffset===undefined || sentAt===undefined || !Number.isFinite(sentAt)) return Infinity
        // The midpoint estimate can be negative after a slow probe reply.
        const age=performance.now()+this.hostOffset-sentAt
        return Math.max(0,age+(bound==="upper" ? this.offsetUncertainty : 0))
    }
    private checkLoaded(returning?: string) {
        const hash = this.loaded.get("host")
        if (!hash || !this.host) return
        if (this.started) {
            if (!returning) return
            if (this.loaded.get(returning) !== hash) {
                this.send("error", messages.version, false, returning)
                this.remove(returning, true)
                return
            }
            this.onPacket("host", { kind: "sync", data: returning, attempt: this.lobby.attempt, room: this.code, v: "" }, false)
            return
        }
        for (const m of this.lobby.members) {
            if (!m.online) continue
            const remote = this.loaded.get(m.id)
            if (!remote) return
            if (remote !== hash) {
                this.send("error", messages.version)
                this.stop(messages.version)
                return
            }
        }
        clearTimeout(this.loadingTimeout)
        this.started = true
        this.onPacket("host", { kind: "sync", attempt: this.lobby.attempt, room: this.code, v: "" }, false)
    }
    private stop(message: string) {
        this.close()
        this.status = message
        this.busy = false
        this.id = "host"
        this.code = ""
        this.accepted = false
        if (this.active) this.exit(message)
        else {
            this.lobby = new AdventureLobby()
            this.roster = new AdventureRoster()
            this.changed("uiReject")
        }
    }
    close() {
        this.choosing = false
        this.authorizations = []
        this.dismissal = undefined
        clearTimeout(this.loadingTimeout)
        this.send("leave")
        this.net?.close()
        this.net = undefined
        clearInterval(this.retry)
        this.deadline = 0
        for (const timer of this.timers.values()) clearTimeout(timer)
        this.timers.clear()
    }
}
