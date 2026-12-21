import { AdventureLobby, invite, messages, nonce, reservedMs } from "./AdventureLobby"
import { WebRtcTransport, type Packet } from "./WebRtcTransport"
import type { Pilot, Launch } from "../AdventureTypes"
import { readLobby } from "./AdventureProtocol"
import { AdventureRoster, type Save } from "../Expedition/AdventurePersistence"
import { pilots } from "../AdventureTypes"
import { capacity, humanLimit } from '../Party/PartyLimits'

export class AdventureSession {
    static fallen(save: Save, hero = save.seats[0].hero) {
        const actor = save.floor?.actors.find((a) => a.id === hero)
        return !!actor && !actor.combat?.revival && (!actor.active || actor.health <= 0)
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
        this.choose(save.seats[0].hero)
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
    changed = () => {}
    exit = (_message: string) => {}
    onPacket = (_id: string, _msg: Packet, _fast: boolean) => {}
    private timers = new Map<string, ReturnType<typeof setTimeout>>()
    private loadingTimeout?: ReturnType<typeof setTimeout>
    private retry?: ReturnType<typeof setInterval>
    private loaded = new Map<string, string>()
    private started = false
    private accepted = false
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
    private update() {
        if (this.host) this.send("lobby", this.lobby)
        this.changed()
    }
    send(kind: string, data: unknown = null, fast = false, to?: string) {
        this.net?.send(kind, data, this.lobby.attempt, fast, to)
    }
    connect(input?: string) {
        if (globalThis.navigator?.onLine === false) return
        if (this.busy || this.net) return
        const room = input === undefined ? nonce() : invite(input)
        if (!room) {
            this.status = messages.invalid
            this.changed()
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
                this.lobby.find(id) ? undefined : this.lobby.attempt ? messages.started : this.lobby.members.length >= humanLimit ? messages.full : undefined,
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
                    localStorage.setItem(`grimfight:return:${data[2]}:${data[0]}`, data[1])
                } catch {
                    this.status = "Retorno exigirá autorização do anfitrião."
                }
                return
            }
            if (kind === "error" && typeof data === "string" && Object.values(messages).includes(data)) {
                if (data === messages.busy) {
                    this.status = data
                    this.changed()
                } else this.stop(data)
                return
            }
            if (kind === "lobby" || kind === "start") {
                const l = readLobby(data, attempt, this.id)
                if (!l || (kind === "lobby" && attempt !== this.lobby.attempt)) return
                const previous = this.lobby.attempt
                this.lobby = l
                this.accepted = true
                this.deadline = 0
                clearInterval(this.retry)
                this.busy = false
                this.status = ""
                this.changed()
                if (kind === "start") {
                    if (!this.active) this.enter()
                    else if (previous !== attempt) this.onPacket(id, msg, false)
                    else this.send("loaded", this.loaded.get(this.id))
                }
                return
            }
        }
        if (attempt !== this.lobby.attempt) return
        if (this.host) {
            if (!this.lobby.find(id)?.online) return
            if (kind === "choose" && !attempt) {
                const [hero, token] = Array.isArray(data) ? data : [data]
                if (!pilots.includes(hero)) return
                const seat = this.roster.seats.find((p) => p.hero === hero)
                if (
                    this.roster.saved &&
                    (!seat ||
                        this.lobby.members.some((m) => m.hero === hero && m.id !== id) ||
                        (seat.token !== token &&
                            this.lobby.find(id)?.hero !== hero &&
                            !confirm(`Autorizar J${this.lobby.find(id)?.slot} a recuperar ${hero} e seus itens sem credencial?`)))
                ) {
                    this.send("error", messages.busy, false, id)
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
    choose(hero: Pilot) {
        if (this.host) {
            if (this.roster.saved && this.roster.seats[0].hero !== hero) return
            this.status = this.lobby.choose(this.id, hero) ?? ""
            this.update()
        } else {
            let token: string | null = null
            try {
                if (this.lobby.expedition) token = localStorage.getItem(`grimfight:return:${this.lobby.expedition}:${hero}`)
            } catch {
                /* manual recovery */
            }
            this.send("choose", [hero, token])
        }
    }
    ready() {
        this.send("ready", [this.lobby.revision, !this.me?.ready])
    }
    start() {
        if (!this.host || !this.lobby.canStart) return
        const expected = this.roster.saved
        const saved = expected && this.current(expected)
        if (expected && !saved) return
        if (this.needsAlly) {
            const message = "Seu herói está caído. Reúna o grupo com um herói vivo para reanimá-lo."
            if (!this.net) this.stop(message)
            return
        }
        const needsDismissal = saved && saved.members.length + this.lobby.members.length > capacity
        const dismissed: AdventureRoster["dismissed"] = []
        while (saved && saved.members.length + this.lobby.members.length > capacity) {
            const index =
                Number(
                    prompt(
                        "Equipamentos voltam à mochila do anfitrião; o excedente fica na entrada. Escolha o NPC a dispensar: " +
                            saved.members.map((m, i) => `${i + 1}. ${m.name} #${m.serial}`).join(", "),
                    ),
                ) - 1
            if (!saved.members[index]) return
            dismissed.push(...(saved.members.splice(index, 1)[0].equipped ?? []))
        }
        if (saved) {
            // A different tab can finish the expedition while the dismissal prompt is open.
            if (needsDismissal && !this.current(saved)) return
            this.roster = new AdventureRoster(saved)
            this.roster.dismissed.push(...dismissed)
        }
        if (!this.lobby.seed) this.lobby.config.seed = crypto.getRandomValues(new Uint32Array(1))[0]
        if (this.lobby.members.length === 1) {
            this.close()
            this.launch({ kind: "adventure", hero: this.me!.hero!, config: this.lobby.config, ...(saved ? { roster: this.roster } : {}) })
            return
        }
        this.restart()
        this.enter()
    }
    restart() {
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
        else this.send("loaded", hash)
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
            this.changed()
        }
    }
    close() {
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
