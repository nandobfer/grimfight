import type Pusher from "pusher-js"
import { messages, version, nonce } from "./AdventureLobby"
import { AdventureProtocol, type Packet } from "./AdventureProtocol"
export type { Packet } from "./AdventureProtocol"
// Local connection identities: a reconnect can reuse a seat but never its Link.
export type Recipients = { record: WeakSet<object> } | { only: WeakSet<object> }

type Access = { id: string; prefix: string; host: string; key: string; token: string; iceServers: RTCIceServer[] }
type Signal = { id: string; v: string; epoch: string; sdp?: RTCSessionDescriptionInit; error?: string }
type Channel = ReturnType<Pusher["subscribe"]>
const event = "client-grim"
const endpoint = "/adventure/signal"
const turnRenewalTimeoutMs = 5000
const options = (data: unknown) => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) })

// SDP includes gathered candidates in one message; no per-candidate Pusher bursts.
async function description(pc: RTCPeerConnection, offer: boolean) {
    await pc.setLocalDescription(offer ? await pc.createOffer() : await pc.createAnswer())
    if (pc.iceGatheringState !== "complete")
        await new Promise<void>((resolve) => {
            const done = () => {
                clearTimeout(timer)
                pc.onicegatheringstatechange = null
                resolve()
            }
            const timer = setTimeout(done, 2400)
            pc.onicegatheringstatechange = () => {
                if (pc.iceGatheringState === "complete") done()
            }
        })
    return pc.localDescription!.toJSON()
}

class Link {
    protocol = new AdventureProtocol()
    pc: RTCPeerConnection
    channels = new Map<string, RTCDataChannel>()
    count = 0
    since = performance.now()
    opened = false
    timer: ReturnType<typeof setTimeout>
    constructor(
        servers: RTCIceServer[],
        readonly epoch: string,
        host: boolean,
        open: () => void,
        receive: (msg: Packet, fast: boolean) => void,
        fail: () => void,
    ) {
        const pc = (this.pc = new RTCPeerConnection({ iceServers: servers }))
        this.timer = setTimeout(fail, 14000)
        pc.onconnectionstatechange = () => {
            if (["failed", "disconnected", "closed"].includes(pc.connectionState)) fail()
        }
        const bind = (c: RTCDataChannel) => {
            if (!["state", "control"].includes(c.label) || this.channels.has(c.label)) return c.close()
            this.channels.set(c.label, c)
            c.onclose = fail
            c.onopen = () => {
                if (!this.opened && this.channels.size === 2 && [...this.channels.values()].every((x) => x.readyState === "open")) {
                    this.opened = true
                    clearTimeout(this.timer)
                    open()
                }
            }
            c.onmessage = ({ data }) => {
                if (performance.now() - this.since > 1000) {
                    this.since = performance.now()
                    this.count = 0
                }
                if (typeof data !== "string" || data.length > 60000 || ++this.count > 400) return fail()
                const msg = this.protocol.decode(data, c.label === "state")
                if (msg) receive(msg, c.label === "state")
            }
        }
        if (host) {
            bind(pc.createDataChannel("control"))
            bind(pc.createDataChannel("state", { ordered: false, maxRetransmits: 0 }))
        } else pc.ondatachannel = (e) => bind(e.channel)
    }
    send(text: string, fast: boolean) {
        const c = this.channels.get(fast ? "state" : "control")
        if (c?.readyState !== "open" || (fast && c.bufferedAmount > 64000)) return
        if (c.bufferedAmount > 4000000 || text.length > 60000) return c.close()
        c.send(text)
        return true
    }
    close() {
        clearTimeout(this.timer)
        this.pc.onconnectionstatechange = this.pc.ondatachannel = null
        for (const c of this.channels.values()) {
            c.onclose = c.onmessage = c.onopen = null
            c.close()
        }
        this.pc.close()
    }
}

// D2/D3, 19/12/2026. Discovery only on the room channel. SDP stays on the private pair.
export class WebRtcTransport {
    private access: Access
    private pusher?: Pusher
    private lobby?: Channel
    private pair?: Channel
    private epoch = ""
    private abort = new AbortController()
    private links = new Map<string, Link>()
    private subscriptions = new Map<string, Channel>()
    private pending = new Set<string>()
    private lastKnock = 0
    private encoder = new AdventureProtocol()
    private timer?: ReturnType<typeof setTimeout>
    constructor(
        readonly room: string,
        readonly host: boolean,
        private hooks: {
            identity: (id: string) => void
            open: (id: string) => void
            receive: (id: string, msg: Packet, fast: boolean) => void
            lost: (id: string) => void
            error: (message: string) => void
            admit: (id: string) => string | undefined
        },
    ) {}
    private async request(data: object, signal = this.abort.signal) {
        const response = await fetch(endpoint, { ...options({ ...data, room: this.room }), signal })
        if (!response.ok) throw Error(response.status === 404 ? messages.gone : messages.offline)
        return response.json()
    }
    async connect() {
        this.timer = setTimeout(() => this.hooks.error(messages.offline), 15000)
        try {
            const [{ default: Client }, a] = await Promise.all([import("pusher-js"), this.request({ op: this.host ? "create" : "join" })])
            if (this.abort.signal.aborted) return
            this.access = a
            this.hooks.identity(a.id)
            this.pusher = new Client(a.key, {
                cluster: "mt1",
                wsHost: a.host,
                wssPort: 443,
                forceTLS: true,
                enabledTransports: ["ws"],
                enableStats: false,
                channelAuthorization: {
                    customHandler: ({ socketId, channelName }, callback) => {
                        this.request({ op: "auth", socket: socketId, channel: channelName, id: a.id, token: a.token }).then(
                            (x) => callback(null, x),
                            (e) => callback(e, null),
                        )
                    },
                },
            })
            this.lobby = this.subscribe(
                "",
                (msg) => {
                    if (this.host) void this.offer(msg)
                },
                () => {
                    if (this.host) {
                        clearTimeout(this.timer)
                        this.hooks.open("host")
                    } else this.knock()
                },
            )
            if (!this.host)
                this.pair = this.subscribe(
                    a.id,
                    (msg) => this.answer(msg),
                    () => this.knock(),
                )
        } catch (e) {
            if (!this.abort.signal.aborted)
                this.hooks.error(e instanceof Error && e.message === messages.gone ? messages.gone : messages.offline)
        }
    }
    private subscribe(id: string, receive: (s: Signal) => void, ready: () => void) {
        const c = this.pusher!.subscribe(this.access.prefix + (id ? "-" + id : ""))
        this.subscriptions.set(id, c)
        c.bind(event, (m: Signal) => {
            if (m && typeof m.id === "string" && typeof m.epoch === "string" && /^[A-F0-9]{16}$/.test(m.epoch)) receive(m)
        })
        c.bind("pusher:subscription_succeeded", ready)
        return c
    }
    knock() {
        if (!this.lobby?.subscribed || !this.pair?.subscribed || this.links.has("host") || Date.now() - this.lastKnock < 5000) return
        this.lastKnock = Date.now()
        clearTimeout(this.timer)
        this.epoch = nonce()
        this.lobby.trigger(event, { id: this.access.id, v: version, epoch: this.epoch })
        this.timer = setTimeout(() => this.hooks.error(messages.gone), 12000)
    }
    private async offer(m: Signal) {
        const id = m.id
        if (!/^[a-f0-9]{24}$/.test(id) || this.pending.has(id) || this.pending.size >= 8 || this.links.has(id) || this.links.size >= 8) return
        this.pending.add(id)
        const begin = async () => {
            this.pending.delete(id)
            const c = this.subscriptions.get(id)
            if (!c?.subscribed) {
                this.release(id)
                return
            }
            const error = m.v !== version ? messages.version : this.hooks.admit(id)
            const base = { v: version, id, epoch: m.epoch }
            if (error) {
                c.trigger(event, { ...base, error })
                this.release(id)
                return
            }
            this.pending.add(id)
            let servers: RTCIceServer[]
            try {
                servers = await this.servers()
            } catch {
                this.release(id)
                return
            } finally {
                this.pending.delete(id)
            }
            if (this.subscriptions.get(id) !== c || !c.subscribed) return
            const link = this.link(id, m.epoch, servers)
            try {
                const sdp = await description(link.pc, true)
                if (this.links.get(id) === link && c.subscribed) c.trigger(event, { ...base, sdp })
            } catch {
                this.fail(id, link)
            }
        }
        const current = this.subscriptions.get(id)
        if (current) {
            void begin()
            return
        }
        let first = true
        const channel = this.subscribe(
            id,
            async (msg) => {
                const link = this.links.get(id)
                if (!link || msg.epoch !== link.epoch || msg.sdp?.type !== "answer" || link.pc.signalingState !== "have-local-offer") return
                try {
                    await link.pc.setRemoteDescription(msg.sdp)
                } catch {
                    this.fail(id, link)
                }
            },
            () => {
                if (first) {
                    first = false
                    void begin()
                }
            },
        )
        channel.bind("pusher:subscription_error", () => {
            this.pending.delete(id)
            this.release(id)
        })
    }
    private async answer(m: Signal) {
        if (m.epoch !== this.epoch || m.id !== this.access.id || this.links.has("host")) return
        clearTimeout(this.timer)
        if (m.error) return this.hooks.error(Object.values(messages).includes(m.error) ? m.error : messages.ice)
        if (m.sdp?.type !== "offer") return this.hooks.error(messages.version)
        let servers: RTCIceServer[]
        try {
            servers = await this.servers()
        } catch {
            if (!this.abort.signal.aborted && m.epoch === this.epoch && !this.links.has("host")) this.hooks.error(messages.offline)
            return
        }
        if (this.abort.signal.aborted || m.epoch !== this.epoch || this.links.has("host")) return
        const link = this.link("host", m.epoch, servers)
        try {
            await link.pc.setRemoteDescription(m.sdp)
            const sdp = await description(link.pc, false)
            if (this.links.get("host") === link) this.pair!.trigger(event, { ...m, sdp })
        } catch {
            this.fail("host", link)
        }
    }
    private async servers(): Promise<RTCIceServer[]> {
        const { id, token, iceServers } = this.access
        if (!iceServers.some((s) => s.username)) return iceServers
        // The Link timeout only starts after this request, including its response body.
        const renewal = new AbortController()
        const timer = setTimeout(() => renewal.abort(), turnRenewalTimeoutMs)
        try {
            const signal = AbortSignal.any([this.abort.signal, renewal.signal])
            return (await this.request({ op: "ice", id, token }, signal)).iceServers
        } finally {
            clearTimeout(timer)
        }
    }
    private link(id: string, epoch: string, servers: RTCIceServer[]) {
        this.links.get(id)?.close()
        const link: Link = new Link(
            servers,
            epoch,
            this.host,
            () => this.hooks.open(id),
            (m, f) => {
                if (m.room === this.room) this.hooks.receive(id, m, f)
            },
            () => this.fail(id, link),
        )
        this.links.set(id, link)
        return link
    }
    private fail(id: string, link: Link) {
        if (this.links.get(id) !== link) return
        this.lastKnock = 0
        this.release(id)
        this.hooks.lost(id)
    }
    release(id: string) {
        this.links.get(id)?.close()
        this.links.delete(id)
        const channel = this.subscriptions.get(id)
        if (channel) {
            channel.unbind_all()
            this.pusher?.unsubscribe(channel.name)
            this.subscriptions.delete(id)
        }
    }
    send(kind: string, data: unknown, attempt: string, fast = false, to?: string, recipients?:Recipients) {
        this.encoder.encode({ kind, data, attempt, v: version, room: this.room }, fast, (text) => {
            for (const [id, link] of this.links) {
                if (!link.opened || (to && to !== id)) continue
                if (recipients && "only" in recipients && !recipients.only.has(link)) continue
                if (link.send(text, fast) && recipients && "record" in recipients) recipients.record.add(link)
            }
        })
    }
    close() {
        clearTimeout(this.timer)
        this.abort.abort()
        for (const link of this.links.values()) link.close()
        this.links.clear()
        this.pusher?.disconnect()
        this.subscriptions.clear()
        if (this.host && this.access)
            void fetch(endpoint, { ...options({ op: "close", room: this.room, id: "host", token: this.access.token }), keepalive: true }).catch(
                () => {},
            )
    }
}
