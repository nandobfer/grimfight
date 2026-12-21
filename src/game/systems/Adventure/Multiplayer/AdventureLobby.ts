import { aimSources, pilots, type Pilot, type AdventureCommand } from "../AdventureTypes"
import { valid, type Config } from "../Dungeon/DungeonGenerator"

import { humanLimit } from '../Party/PartyLimits'
export const version = "adventure-4:dark-2:pilots-4:economy-7:party-5:expedition-7:surfaces-1:lights-1:themes-1:aim-1"
export const reservedMs = 30000
export const messages = {
    full: `A sala já possui ${humanLimit} jogadores.`,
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
    config: Config = { theme: "dark-dungeon", size: "medium", seed: 0, floor: 1 }
    seed = ""
    revision = 0
    attempt = ""
    find(id: string) {
        return this.members.find((m) => m.id === id)
    }
    add(id: string) {
        if (this.attempt) return messages.started
        if (this.members.length >= humanLimit || this.find(id)) return messages.full
        let slot = 2
        while (this.members.some(m => m.slot === slot)) slot++
        this.members.push({ id, slot, ready: false, online: true })
    }
    configure(size: Config["size"], seed: string,theme=this.config.theme) {
        if (this.attempt || seed.length > 32) return
        const config = { ...this.config, theme,size, seed: Number(seed) }
        this.config = valid(config) ? config : { ...config, seed: 0 }
        this.seed = seed
        this.revision++
        for (const m of this.members) m.ready = m.id === "host"
    }
    choose(id: string, hero: Pilot) {
        const m = this.find(id)
        if (this.attempt || !m || !pilots.includes(hero) || this.members.some((n) => n !== m && n.hero === hero)) return messages.busy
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
