import { aimSources, pilots, type Pilot, type AdventureCommand } from "../AdventureTypes"
import { valid, type Config } from "../Dungeon/DungeonGenerator"

import { humanLimit } from '../Party/PartyLimits'
import { desktop } from '../../../../platform/desktop'
export const version = "adventure-4:dark-2:pilots-8:economy-9:party-7:expedition-12:surfaces-1:lights-1:themes-4:aim-1:actions-26"
export const reservedMs = 30000
export const messages = {
    full: `Grupo cheio: os ${humanLimit} lugares estão ocupados.`,
    busy: "Este herói já foi escolhido por outro jogador.",
    started: "Esta aventura já começou.",
    invalid: "Convite inválido. Confira o código informado.",
    gone: "Esta sala não está mais disponível.",
    closed: "O anfitrião encerrou a sessão.",
    expired: "O tempo para reconectar terminou.",
    version: "As versões do jogo são incompatíveis. Atualize a página.",
    offline: "Não foi possível conectar ao multiplayer. Você ainda pode jogar sozinho.",
    ice: "Não foi possível estabelecer conexão com o anfitrião.",
}
/** Text shown to the player. `messages` travels between peers, so it never changes with the platform. */
export function playerMessage(message: string) {
    return message === messages.version && desktop() ? "As versões do jogo são incompatíveis. Reabra o jogo para atualizar." : message
}
export function nonce(bytes = 8) {
    return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (x) => x.toString(16).padStart(2, "0"))
        .join("")
        .toUpperCase()
}
export function invite(s: string) {
    const key = s.trim().toUpperCase()
    return /^[A-F0-9]{16}$/.test(key) ? key : undefined
}
export type Member = { id: string; slot: number; hero?: Pilot; ready: boolean; online: boolean }
/** Heroes the shared-trait preview gives each human seat, whatever the player picked. */
export const sharedHeroes = ["laherce", "vania", "megumin", "maximus"] as const satisfies readonly Pilot[]
/**
 * The hero a human seat actually fights with: the shared preview replaces the pick by seat.
 * Pass `sharedPreview(lobby)`: a solo launch drops the session, so the preview only applies with company.
 */
export function seatHero(shared: boolean, m: Pick<Member, "slot" | "hero">): Pilot | undefined {
    return shared ? sharedHeroes[m.slot - 1] : m.hero
}
/** Whether the shared-trait preview replaces the human heroes: only a cooperative launch keeps it. */
export function sharedPreview(lobby: { shared: boolean; members: readonly unknown[] }) {
    return lobby.shared && lobby.members.length > 1
}
/** A lobby seat taken by an AI companion. It is always ready and never counts as a human. */
export type LobbyNpc = { slot: number; hero: Pilot }
export function commandValid(c: AdventureCommand, id: string, attempt: string) {
    const p = c?.interaction
    return (
        !!c &&
        c.playerId === id &&
        c.encounterId === attempt &&
        Number.isSafeInteger(c.sequence) &&
        c.sequence > 0 &&
        [c.moveX, c.moveY, c.aimX, c.aimY].every(Number.isFinite) &&
        Math.hypot(c.moveX, c.moveY) <= 1.00001 &&
        Math.hypot(c.aimX, c.aimY) <= 1.00001 &&
        (c.aimSource === undefined || aimSources.includes(c.aimSource)) &&
        (p === undefined ||
            p === "key" ||
            (!!p && Number.isFinite(p.x) && Number.isFinite(p.y) && Math.abs(p.x) < 10000 && Math.abs(p.y) < 10000))
    )
}
import type { FloorState } from '../Expedition/AdventureFloorState'
import type { AdventureBossPlan } from '../Expedition/AdventureBossPlan'
export class AdventureLobby {
    materialized?: Pick<FloorState,'treasure'|'layout'|'encounters'>
    /** The floor boss the host resolved for this attempt; guests never roll their own. */
    boss?: AdventureBossPlan
    // Actor indices remain fixed until the next attempt, even after a permanent departure.
    actors?: Pick<Member, "id" | "slot" | "hero">[]
    expedition?: string
    shared = false
    members: Member[] = [{ id: "host", slot: 1, hero: "maximus", ready: true, online: true }]
    npcs: LobbyNpc[] = []
    /** Heroes of the companions saved in the expedition being resumed, shown read-only to everyone in the lobby. */
    companions: Pilot[] = []
    config: Config = { theme: "dark-dungeon", size: "medium", seed: 0, floor: 1 }
    seed = ""
    revision = 0
    attempt = ""
    find(id: string) {
        return this.members.find((m) => m.id === id)
    }
    occupied(slot: number) {
        return this.members.some((m) => m.slot === slot) || this.npcs.some((n) => n.slot === slot)
    }
    /** First seat nobody holds: players, players reconnecting and NPCs all keep theirs. */
    get freeSlot() {
        for (let slot = 2; slot <= humanLimit; slot++) if (!this.occupied(slot)) return slot
    }
    /** Who holds the hero: a player other than `id`, or an NPC on a seat other than `slot`. */
    taken(hero: Pilot, except: { id?: string; slot?: number } = {}) {
        return this.members.some((m) => m.id !== except.id && m.hero === hero) || this.npcs.some((n) => n.slot !== except.slot && n.hero === hero)
    }
    /** Whether an NPC on `slot` may use the hero: nobody else picked it and no human seat fights with it. */
    npcCanUse(hero: Pilot, slot: number) {
        return !this.taken(hero, { slot }) && !this.members.some((m) => seatHero(sharedPreview(this), m) === hero)
    }
    /** Drops NPCs whose hero a human seat now fights with (a guest took a seat with the shared preview on, or it turned on with company). */
    reconcileNpcs() {
        const kept = this.npcs.filter((n) => !this.members.some((m) => seatHero(sharedPreview(this), m) === n.hero))
        const changed = kept.length !== this.npcs.length
        if (changed) this.npcs = kept
        return changed
    }
    add(id: string) {
        if (this.attempt) return messages.started
        const slot = this.freeSlot
        if (!slot || this.find(id)) return messages.full
        this.members.push({ id, slot, ready: false, online: true })
        this.reconcileNpcs()
    }
    /** Seats an NPC on a free seat or switches the hero of the NPC already there. Saved expeditions keep their own companions. */
    setNpc(slot: number, hero: Pilot) {
        if (this.attempt) return messages.started
        if (this.expedition || !Number.isInteger(slot) || slot < 2 || slot > humanLimit || this.members.some((m) => m.slot === slot)) return messages.full
        if (!pilots.includes(hero) || !this.npcCanUse(hero, slot)) return messages.busy
        const current = this.npcs.find((n) => n.slot === slot)
        if (current) current.hero = hero
        else this.npcs = [...this.npcs, { slot, hero }].sort((a, b) => a.slot - b.slot)
    }
    removeNpc(slot: number) {
        if (this.attempt || !this.npcs.some((n) => n.slot === slot)) return false
        this.npcs = this.npcs.filter((n) => n.slot !== slot)
        return true
    }
    configure(size: Config["size"], seed: string,theme=this.config.theme) {
        if (this.attempt || seed.length > 32) return
        const config = { ...this.config, theme,size, seed: Number(seed) }
        this.config = valid(config) ? config : { ...config, seed: 0 }
        this.seed = seed
        this.revision++
        this.reconcileNpcs()
        for (const m of this.members) m.ready = m.id === "host"
    }
    choose(id: string, hero: Pilot) {
        const m = this.find(id)
        if (this.attempt || !m || !pilots.includes(hero) || this.taken(hero, { id })) return messages.busy
        if (m.hero !== hero) {
            m.hero = hero
            m.ready = id === "host"
        }
    }
    ready(id: string, revision: number, value: boolean) {
        const m = this.find(id)
        if (!this.attempt && m?.hero && revision === this.revision && typeof value === "boolean") m.ready = value
    }
    get validSeed() {
        return /^\d*$/.test(this.seed) && Number(this.seed) === this.config.seed && valid(this.config)
    }
    get canStart() {
        return !this.attempt && this.validSeed && this.members.every((m) => m.online && m.hero && m.ready)
    }
}
