import { dungeons } from "../Dungeon/DungeonThemeRegistry"
import { generate, tile, valid } from "../Dungeon/DungeonGenerator"
import { pilots, type Point } from "../AdventureTypes"
import { capacity, humanLimit } from "../Party/PartyLimits"
import { companions } from "../Party/AdventureRecruitment"
import { AdventureLobby, invite, version } from "./AdventureLobby"
import { validBossPlan } from "../Expedition/AdventureBossPlan"

export type Packet = { kind: string; data?: unknown; attempt: string; v: string; room: string }

function validMaterialized(config: AdventureLobby["config"], floor: NonNullable<AdventureLobby["materialized"]>) {
    const map = generate(config, 24, {})
    const walkable = (p: Point) =>
        p && Number.isFinite(p.x) && Number.isFinite(p.y) && map.free(Math.floor(p.x / tile), Math.floor(p.y / tile))
    const { layout, treasure, encounters } = floor
    const family: readonly string[] = dungeons[config.theme].family
    return (
        (!treasure || (map.rooms[treasure.room]?.role === "sala" && walkable(treasure.chest))) &&
        walkable(layout?.shop) &&
        Array.isArray(layout.chests) &&
        layout.chests.every((c) => walkable(c) && /^chest:\d+$/.test(c.id) && ["chest", "treasure"].includes(c.source)) &&
        Array.isArray(encounters) &&
        encounters.length > 0 &&
        new Set(encounters.map((g) => g?.room)).size === encounters.length &&
        encounters.every(
            (g) =>
                map.rooms[g?.room]?.role === "sala" &&
                Array.isArray(g.members) &&
                g.members.length > 0 &&
                g.members.length <= 3 &&
                g.members.every(
                    (m, i) =>
                        m?.id === `${g.room}:${i}` &&
                        family.includes(m.name) &&
                        walkable(m.origin) &&
                        Number.isSafeInteger(m.seed) &&
                        Array.isArray(m.patrol),
                ),
        )
    )
}

export function readLobby(input: unknown, attempt: string, id: string) {
    const l = input as AdventureLobby
    if (
        !l?.config ||
        !valid(l.config) ||
        !Array.isArray(l.members) ||
        l.members.length < 1 ||
        l.members.length > humanLimit ||
        l.members[0]?.slot !== 1 ||
        !Number.isSafeInteger(l.revision) ||
        l.revision < 0 ||
        typeof l.seed !== "string" ||
        l.seed.length > 32 ||
        l.attempt !== attempt ||
        (attempt && invite(attempt) !== attempt) ||
        l.members[0]?.id !== "host" ||
        !l.members.some((m) => m?.id === id)
    )
        return
    const lobby = new AdventureLobby()
    if (typeof l.expedition === "string" && /^[A-F0-9]{32}$/.test(l.expedition)) lobby.expedition = l.expedition
    lobby.shared = l.shared === true
    lobby.members = []
    for (const m of l.members) {
        if (
            !m ||
            typeof m.id !== "string" ||
            (m.id !== "host" && !/^[a-f0-9]{24}$/.test(m.id)) ||
            !Number.isInteger(m.slot) ||
            m.slot < 1 ||
            m.slot > humanLimit ||
            typeof m.online !== "boolean" ||
            typeof m.ready !== "boolean" ||
            (m.hero !== undefined && !pilots.includes(m.hero)) ||
            (attempt && !m.hero) ||
            lobby.members.some((n) => n.id === m.id || n.slot === m.slot || (m.hero && m.hero === n.hero))
        )
            return
        lobby.members.push(m)
    }
    if (!Array.isArray(l.npcs) || l.npcs.length > humanLimit - lobby.members.length) return
    for (const n of l.npcs) {
        if (
            !n ||
            !Number.isInteger(n.slot) ||
            n.slot < 2 ||
            n.slot > humanLimit ||
            !pilots.includes(n.hero) ||
            lobby.occupied(n.slot) ||
            !lobby.npcCanUse(n.hero, n.slot)
        )
            return
        lobby.npcs.push({ slot: n.slot, hero: n.hero })
    }
    // Saved companions only exist when resuming, and never beside NPCs of a new adventure.
    if (
        !Array.isArray(l.companions) ||
        l.companions.length >= capacity ||
        (l.companions.length && (!lobby.expedition || lobby.npcs.length)) ||
        !l.companions.every((c) => (companions as readonly string[]).includes(c))
    )
        return
    lobby.companions = [...l.companions]
    if (attempt) {
        const actors = l.actors
        if (!Array.isArray(actors) || actors.length > humanLimit || actors[0]?.id !== "host") return
        for (const a of actors) {
            if (
                !a?.hero ||
                !pilots.includes(a.hero) ||
                typeof a.id !== "string" ||
                (a.id !== "host" && !/^[a-f0-9]{24}$/.test(a.id)) ||
                !Number.isInteger(a.slot) ||
                a.slot < 1 ||
                a.slot > humanLimit ||
                actors.some((b) => b !== a && (b?.id === a.id || b?.slot === a.slot || b?.hero === a.hero))
            )
                return
        }
        if (lobby.members.some((m) => !actors.some((a) => a.id === m.id && a.slot === m.slot && a.hero === m.hero))) return
        lobby.actors = actors
        if (!validBossPlan(l.config, l.boss)) return
        lobby.boss = l.boss
        if (l.materialized !== undefined) {
            if (!l.materialized || !validMaterialized(l.config, l.materialized)) return
            lobby.materialized = l.materialized
        }
    }
    lobby.config = l.config
    lobby.seed = l.seed
    lobby.revision = l.revision
    lobby.attempt = attempt
    return lobby
}

// Only the visual snapshot is quantized. The host retains every projectile and impact.
const lunarKeys = ["luna-arcane", "luna-impact", "fx-holyhit"]
const lunarFrames = ["luna-arcane", "luna-impact", "holy-hit"]
// Host-only provenance: keep the wire tuple unchanged.
export const quiverHolyRows = new WeakSet<object>()
function encodeFrame(packet: Packet, limit: number) {
    const frame = packet.data as { shots?: unknown[] }
    if (packet.kind !== "frame" || !Array.isArray(frame?.shots)) return JSON.stringify(packet)
    const lunar: number[][] = []
    let holyLight: unknown
    const shots = frame.shots.filter((row) => {
        if (!Array.isArray(row) || row.length < 14 || row.length > 15) return true
        const [id, key, name, x, y, angle, sx, sy, flipX, flipY, depth, ox, oy, alpha, light] = row
        const kind = lunarKeys.indexOf(key)
        if (key === "fx-holyhit" ? !quiverHolyRows.has(row) : !!light) return true
        if (kind < 0 || sx !== sy || flipX || flipY || ox !== 0.5 || oy !== 0.5) return true
        const prefix = lunarFrames[kind]
        const index = Number(String(name).slice(prefix.length + 1))
        if (!Number.isSafeInteger(index) || name !== `${prefix}-${index}`) return true
        const compact = [
            id,
            kind,
            index,
            Math.round(x * 4),
            Math.round(y * 4),
            Math.round(angle * 1000),
            Math.round(sx * 1000),
            depth,
            Math.floor(alpha * 255),
        ]
        // HolyHit shares one light preset; only its age varies between impacts.
        if (light) {
            holyLight ??= light.params
            compact.push(Math.round(light.elapsed))
        }
        lunar.push(compact)
        return false
    })
    if (!lunar.length) return JSON.stringify(packet)
    const serialize = (rows: number[][]) => JSON.stringify({ ...packet, data: { ...frame, shots, lunar: rows, holyLight } })
    let text = serialize(lunar)
    // An unordered frame cannot rely on the preceding frame or on delivery of fragments.
    // When even compact visuals overflow, reserve the world state and spread samples across volleys.
    let count = lunar.length
    while (text.length > limit && count) {
        count = Math.floor(count / 2)
        text = serialize(Array.from({ length: count }, (_, i) => lunar[Math.floor((i * lunar.length) / count)]))
    }
    return text
}

function expandFrame(packet: Packet) {
    const frame = packet.data as { shots?: unknown[]; lunar?: unknown[]; holyLight?: unknown }
    if (packet.kind !== "frame" || !Array.isArray(frame?.shots) || !Array.isArray(frame.lunar)) return
    for (const row of frame.lunar) {
        if (!Array.isArray(row) || (row.length !== 9 && row.length !== 10) || !row.every(Number.isFinite)) continue
        const [id, kind, index, x, y, angle, scale, depth, alpha, elapsed] = row
        const key = lunarKeys[kind]
        if (!key || !Number.isSafeInteger(index) || scale <= 0 || alpha < 0 || alpha > 255) continue
        frame.shots.push([
            id,
            key,
            `${lunarFrames[kind]}-${index}`,
            x / 4,
            y / 4,
            angle / 1000,
            scale / 1000,
            scale / 1000,
            false,
            false,
            depth,
            0.5,
            0.5,
            alpha / 255,
            ...(key === "fx-holyhit" && elapsed !== undefined ? [{ params: frame.holyLight, elapsed }] : []),
        ])
    }
    delete frame.lunar
    delete frame.holyLight
}

// Control is ordered, so only one incomplete message can exist per peer. Keep
// fragments below the interoperable SCTP limit, including UTF-8 expansion.
export class AdventureProtocol {
    static readonly chunk = 4000
    static readonly limit = 256000
    private partial = ""
    encode(packet: Packet, fast: boolean, emit: (text: string) => void) {
        const limit = fast ? 60000 : AdventureProtocol.limit
        const text = encodeFrame(packet, limit)
        if (text.length > limit) return
        if (fast || text.length <= AdventureProtocol.chunk) return emit(text)
        for (let i = 0; i < text.length; i += AdventureProtocol.chunk) {
            const end = i + AdventureProtocol.chunk
            emit((end < text.length ? "+" : "=") + text.slice(i, end))
        }
    }
    decode(data: string, fast: boolean): Packet | undefined {
        if (!fast && (data[0] === "+" || data[0] === "=")) {
            if (data.length > AdventureProtocol.chunk + 1 || this.partial.length + data.length > AdventureProtocol.limit + 1) {
                this.partial = ""
                return
            }
            this.partial += data.slice(1)
            if (data[0] === "+") return
            data = this.partial
        }
        if (!fast) this.partial = ""
        let m: Packet
        try {
            m = JSON.parse(data)
        } catch {
            return
        }
        if (m?.v === version && typeof m.kind === "string" && typeof m.room === "string" && typeof m.attempt === "string") {
            expandFrame(m)
            return m
        }
    }
}
