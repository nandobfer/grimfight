import { messages, playerMessage, seatHero, sharedPreview, type LobbyNpc, type Member } from "../Multiplayer/AdventureLobby"
import type { SessionDecision } from "../Multiplayer/AdventureSession"
import { heroFallen, type Save } from "../Expedition/AdventurePersistence"
import { entryProgress } from "../Expedition/AdventureExperience"
import { dungeonLabel } from "../Dungeon/DungeonThemeRegistry"
import { presets, type Config } from "../Dungeon/DungeonGenerator"
import { humanLimit } from "../Party/PartyLimits"
import { training, type Pilot } from "../AdventureTypes"
import { heroDisplayName } from "./AdventureHeroCatalog"

/** Everything the lobby screen reads from the session, the storage and the browser in one frame. */
export type LobbySnapshot = {
    id: string
    host: boolean
    code: string
    busy: boolean
    status: string
    deadline: number
    now: number
    /** The local player asked to join a room by link or code. */
    joining: boolean
    online: boolean
    needsAlly: boolean
    lobby: {
        members: readonly Member[]
        npcs: readonly LobbyNpc[]
        /** Saved companions replicated by the host while resuming. */
        companions?: readonly Pilot[]
        config: Config
        seed: string
        validSeed: boolean
        canStart: boolean
        shared: boolean
        expedition?: string
    }
    /** Checkpoint being resumed by the host (roster.saved). */
    saved?: Save
    /** Checkpoint available in storage. */
    checkpoint?: Save | "invalid"
    decision?: SessionDecision
}

export type LobbyRole = "solo" | "creating" | "joining" | "host" | "guest"
export type SeatState = "Anfitrião" | "Pronto" | "Aguardando" | "Escolhendo" | "Reconectando"
export type LobbySeat =
    | { slot: number; empty: false; npc: false; you: boolean; host: boolean; hero?: Pilot; heroName: string; state: SeatState; online: boolean; ready: boolean }
    | { slot: number; empty: false; npc: true; hero: Pilot; heroName: string; state: "Pronto"; editable: boolean }
    | { slot: number; empty: true; text: string; addNpc: boolean }
/** `reservedBy` is the seat holding the hero; `npc` tells whether that seat is an NPC. */
export type HeroState = { mine: boolean; reservedBy?: number; npc?: boolean; unavailable: boolean }
export const npcBadge = "NPC"
export const emptyHostText = "Lugar livre · convide um amigo"
export type NoticeSeverity = "error" | "warning" | "info"
export type LobbyNotice = { key: string; severity: NoticeSeverity; text: string }
export type CheckpointView =
    | { kind: "invalid"; text: string }
    | {
          kind: "save"
          hero: Pilot
          heroName: string
          floor: number
          inProgress: boolean
          level: number
          theme: Config["theme"]
          dungeon: string
          size: string
          date: string
          heroes: { hero: Pilot; name: string; fallen: boolean }[]
          companions: string[]
          fallen: boolean
          solo: { enabled: boolean; reason?: string }
          gather: { enabled: boolean; reason?: string }
      }
export type ConfigView = {
    editable: boolean
    theme: Config["theme"]
    dungeon: string
    size: Config["size"]
    sizeLabel: string
    seed: string
    validSeed: boolean
    /** Who decides the settings when the local player cannot edit them. */
    source?: string
}
export type InviteView =
    | { kind: "create"; enabled: boolean; reason?: string }
    | { kind: "room"; code: string }
    | { kind: "none" }
export type PrimaryAction = { kind: "start" | "ready"; label: string; enabled: boolean; hint?: string }
export type LobbyView = {
    role: LobbyRole
    roleLabel: string
    you?: Member
    level: number
    seats: LobbySeat[]
    members: number
    heroLocked?: Pilot
    config: ConfigView
    invite: InviteView
    checkpoint?: CheckpointView
    primary: PrimaryAction
    notices: LobbyNotice[]
    /** Hero states for the local player's pick or, with `npcSlot`, for the NPC being chosen on that seat. */
    heroState: (hero: Pilot, npcSlot?: number) => HeroState
    /** Whether this player seats, switches and removes NPCs. */
    managesNpcs: boolean
    /** Companions of the expedition being resumed, read-only and apart from the seats players take. */
    savedCompanions: { hero: Pilot; name: string }[]
}

export const offlineNotice = "Sem conexão: só a aventura solo está disponível."
export const fallenText = "Seu herói está caído. Reúna o grupo com um herói vivo para reanimá-lo."
export const allyText = "É preciso um herói vivo para reanimar o anfitrião."
export const seedHint = "Seed: 0 a 4294967295"
export const sharedText = "Prévia cooperativa: J1 Laherce, J2 Vania, J3 Megamin e J4 Maximus ao iniciar."
export const invalidCheckpoint = "Expedição incompatível ou armazenamento indisponível. Nova aventura vai descartá-la."
export const connecting = "Conectando…"
const roleLabels: Record<LobbyRole, string> = { solo: "Solo", creating: "Anfitrião", joining: "Entrando", host: "Anfitrião", guest: "Convidado" }

export function lobbyRole(s: Pick<LobbySnapshot, "host" | "code" | "busy" | "joining" | "lobby" | "id">): LobbyRole {
    if (s.host) {
        if (s.code) return "host"
        if (s.busy) return s.joining ? "joining" : "creating"
        return "solo"
    }
    return s.lobby.members.some((m) => m.id === s.id) ? "guest" : "joining"
}

export function seatState(m: Pick<Member, "id" | "hero" | "ready" | "online">): SeatState {
    if (!m.online) return "Reconectando"
    if (m.id === "host") return "Anfitrião"
    if (m.ready) return "Pronto"
    return m.hero ? "Aguardando" : "Escolhendo"
}

export function statusSeverity(status: string): NoticeSeverity {
    if (status === connecting) return "info"
    if (status === messages.busy) return "warning"
    return Object.values(messages).includes(status) ? "error" : "warning"
}

function checkpointView(save: Save | "invalid", s: LobbySnapshot): CheckpointView {
    if (save === "invalid") return { kind: "invalid", text: invalidCheckpoint }
    const fallen = heroFallen(save)
    const busy = s.busy || !!s.code
    return {
        kind: "save",
        hero: save.seats[0].hero,
        heroName: heroDisplayName(save.seats[0].hero),
        floor: save.config.floor,
        inProgress: !!save.floor,
        level: entryProgress(save).level,
        theme: save.config.theme,
        dungeon: dungeonLabel(save.config.theme),
        size: presets[save.config.size].label,
        date: new Date(save.date).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }),
        heroes: save.seats.map((p) => ({ hero: p.hero, name: heroDisplayName(p.hero), fallen: heroFallen(save, p.hero) })),
        companions: save.members.map((m) => heroDisplayName(m.name)),
        fallen,
        solo: busy ? { enabled: false } : fallen ? { enabled: false, reason: fallenText } : { enabled: true },
        gather: busy ? { enabled: false } : !s.online ? { enabled: false, reason: offlineNotice } : { enabled: true },
    }
}

/** What stops the host from starting, in the order the player can act on it. */
function hostHint(s: LobbySnapshot, you?: Member) {
    const { lobby } = s
    if (!you?.hero) return "Escolha um herói para iniciar."
    if (!lobby.validSeed) return "Corrija a seed para iniciar."
    if (s.needsAlly) return allyText
    const away = lobby.members.find((m) => !m.online)
    if (away) return `J${away.slot} está reconectando.`
    const choosing = lobby.members.find((m) => !m.hero)
    if (choosing) return `Aguardando J${choosing.slot} escolher um herói.`
    const waiting = lobby.members.filter((m) => !m.ready).map((m) => `J${m.slot}`)
    if (waiting.length) return `Aguardando ${waiting.join(", ")} ficar${waiting.length > 1 ? "em" : ""} pronto${waiting.length > 1 ? "s" : ""}.`
    if (s.decision) return "Responda ao pedido pendente para continuar."
}

export function lobbyView(s: LobbySnapshot): LobbyView {
    const role = lobbyRole(s)
    const { lobby } = s
    const you = lobby.members.find((m) => m.id === s.id)
    const guestSide = role === "guest" || role === "joining"
    const level = s.saved ? entryProgress(s.saved).level : training.level
    const heroLocked = s.host && s.saved ? s.saved.seats[0].hero : undefined
    const managesNpcs = s.host && !s.saved && !s.busy && (role === "solo" || role === "host")
    const npcs = role === "joining" ? [] : lobby.npcs
    const seats: LobbySeat[] = []
    for (let slot = 1; slot <= humanLimit; slot++) {
        const m = role === "joining" ? undefined : lobby.members.find((n) => n.slot === slot)
        const npc = npcs.find((n) => n.slot === slot)
        if (npc && !m) {
            seats.push({ slot, empty: false, npc: true, hero: npc.hero, heroName: heroDisplayName(npc.hero), state: "Pronto", editable: managesNpcs })
            continue
        }
        seats.push(
            m
                ? {
                      slot,
                      empty: false,
                      npc: false,
                      you: m.id === s.id,
                      host: m.id === "host",
                      hero: m.hero,
                      heroName: m.hero ? heroDisplayName(m.hero) : "Escolhendo herói",
                      state: seatState(m),
                      online: m.online,
                      ready: m.ready,
                  }
                : {
                      slot,
                      empty: true,
                      text: role === "host" || role === "solo" || role === "creating" ? emptyHostText : "Lugar livre",
                      addNpc: managesNpcs,
                  },
        )
    }
    const editable = s.host && !s.saved && (role === "solo" || role === "host")
    const config: ConfigView = {
        editable,
        theme: lobby.config.theme,
        dungeon: dungeonLabel(lobby.config.theme),
        size: lobby.config.size,
        sizeLabel: presets[lobby.config.size].label,
        seed: lobby.seed,
        validSeed: lobby.validSeed,
        source: editable ? undefined : s.saved ? "Definida pela expedição salva" : s.host ? "Aguarde a sala abrir" : "Definida pelo anfitrião",
    }
    const invite: InviteView = guestSide
        ? { kind: "none" }
        : s.code
          ? { kind: "room", code: s.code }
          : !s.online
            ? { kind: "create", enabled: false, reason: offlineNotice }
            : { kind: "create", enabled: !s.busy }
    let primary: PrimaryAction
    if (role === "joining") primary = { kind: "ready", label: "Estou pronto", enabled: false, hint: "Entrando na sala…" }
    else if (role === "guest")
        primary = {
            kind: "ready",
            label: you?.ready ? "Cancelar prontidão" : "Estou pronto",
            enabled: !!you?.hero && !s.busy,
            hint: !you?.hero ? "Escolha um herói para ficar pronto." : you.ready ? "Aguardando o anfitrião iniciar." : undefined,
        }
    else {
        const label = s.checkpoint && !s.saved ? "Nova aventura" : "Iniciar aventura"
        const enabled = lobby.canStart && !s.busy && !s.needsAlly && !s.decision
        primary = {
            kind: "start",
            label,
            enabled,
            hint:
                role === "creating"
                    ? "Abrindo a sala…"
                    : enabled
                      ? label === "Nova aventura"
                          ? "A expedição salva será apagada."
                          : undefined
                      : hostHint(s, you),
        }
    }
    const notices: LobbyNotice[] = []
    if (!s.online) notices.push({ key: "offline", severity: "warning", text: offlineNotice })
    if (s.status) notices.push({ key: "status", severity: statusSeverity(s.status), text: playerMessage(s.status) })
    if (s.deadline && !s.host)
        notices.push({
            key: "reconnect",
            severity: "warning",
            text: `Reconectando ao anfitrião… ${Math.max(0, Math.ceil((s.deadline - s.now) / 1000))} s restantes.`,
        })
    if (s.needsAlly) notices.push({ key: "ally", severity: "warning", text: allyText })
    if (!lobby.validSeed) notices.push({ key: "seed", severity: "error", text: seedHint })
    if (lobby.shared) notices.push({ key: "shared", severity: "info", text: sharedText })
    // One reservation rule for players and NPCs: whoever else holds the hero, a player or another NPC seat.
    const heroState = (hero: Pilot, npcSlot?: number): HeroState => {
        const editing = npcSlot !== undefined
        // An NPC also cannot take the hero a human seat fights with in the shared preview.
        const player =
            role === "joining"
                ? undefined
                : lobby.members.find((m) => (m.hero === hero || (editing && seatHero(sharedPreview(lobby), m) === hero)) && (editing || m.id !== s.id))
        const npc = npcs.find((n) => n.hero === hero && n.slot !== npcSlot)
        const reservedBy = player?.slot ?? npc?.slot
        return {
            mine: editing ? npcs.some((n) => n.slot === npcSlot && n.hero === hero) : you?.hero === hero,
            reservedBy,
            ...(reservedBy !== undefined && !player ? { npc: true } : {}),
            unavailable: reservedBy !== undefined || role === "joining" || s.busy || (editing && !managesNpcs),
        }
    }
    return {
        role,
        roleLabel: role === "guest" && you ? `Convidado · J${you.slot}` : roleLabels[role],
        you,
        level,
        seats,
        members: role === "joining" ? 0 : lobby.members.length + npcs.length,
        heroLocked,
        config,
        invite,
        checkpoint: s.host && s.checkpoint && !s.code ? checkpointView(s.checkpoint, s) : undefined,
        primary,
        notices,
        heroState,
        managesNpcs,
        // Guests have no checkpoint: the host replicates the saved companions with the lobby.
        savedCompanions: (s.saved?.members.map((m): Pilot => m.name) ?? lobby.companions ?? []).map((hero) => ({ hero, name: heroDisplayName(hero) })),
    }
}
