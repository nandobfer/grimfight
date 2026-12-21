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

// Control is ordered, so only one incomplete message can exist per peer. Keep
// fragments below the interoperable SCTP limit, including UTF-8 expansion.
export class AdventureProtocol {
    static readonly chunk = 4000
    static readonly limit = 256000
    private partial = ""
    encode(packet: Packet, fast: boolean, emit: (text: string) => void) {
        const text = JSON.stringify(packet)
        if (text.length > AdventureProtocol.limit) return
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
        if (m?.v === version && typeof m.kind === "string" && typeof m.room === "string" && typeof m.attempt === "string") return m
    }
}
