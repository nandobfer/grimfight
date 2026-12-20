import { pilots, type Pilot } from "../AdventureTypes"
import { valid, type Config } from "../Dungeon/DungeonGenerator"
import { restore, type Wallet } from "../Economy/AdventureInventory"
import type { Catalog } from "../Economy/AdventureLoot"
import { companions, type Companion } from "../Party/AdventureRecruitment"
import { nonce } from "../Multiplayer/AdventureLobby"

export type Recruit = { name: Companion; serial: number; owner: Pilot; equipped?: Wallet["equipped"] }
export type Seat = { hero: Pilot; token: string; wallet: Wallet }
export type Save = { version: 1; generator: 1; id: string; revision: number; date: number; config: Config; seats: Seat[]; members: Recruit[]; returns?: Wallet["equipped"] }
export const previewMode = () => new URLSearchParams(globalThis.location?.search).get("preview")
export function validate(s: Save, catalog: Catalog) {
    if (
        s.version !== 1 ||
        s.generator !== 1 ||
        !valid(s.config) ||
        !Number.isSafeInteger(s.config.floor + 1) ||
        !Number.isSafeInteger(s.revision) ||
        s.revision < 1 ||
        !Number.isSafeInteger(s.date) ||
        !/^([A-F0-9]{32})$/.test(s.id) ||
        !Array.isArray(s.seats) ||
        !Array.isArray(s.members) ||
        s.members.length > 5 ||
        new Set(s.seats.map((p) => p.hero)).size !== s.seats.length ||
        new Set(s.seats.map((p) => p.token)).size !== s.seats.length ||
        s.seats.some((p) => !pilots.includes(p.hero) || p.wallet.playerId !== p.hero || !/^[A-F0-9]{32}$/.test(p.token)) ||
        new Set(s.members.map((m) => m.serial)).size !== s.members.length ||
        s.members.some(
            (m) =>
                !companions.includes(m.name) ||
                !Number.isSafeInteger(m.serial) ||
                m.serial < 1 ||
                m.serial > 100000 ||
                !s.seats.some((p) => p.hero === m.owner),
        )
    )
        throw Error("Expedição incompatível")
    const seen = new Set<string>()
    restore({ version: 1, players: s.seats.map((p) => p.wallet) }, catalog, seen)
    for (const m of s.members)
        if (m.equipped !== undefined) {
            restore({ version: 1, players: [{ playerId: `npc:${m.serial}`, gold: 0, inventory: [], equipped: m.equipped }] }, catalog, seen)
        }
    if (s.returns !== undefined) {
        if (!Array.isArray(s.returns)) throw Error("Devoluções inválidas")
        for (const item of s.returns)
            restore({ version: 1, players: [{ playerId: "return", gold: 0, inventory: [], equipped: [item] }] }, catalog, seen)
    }
    return s
}
export class AdventurePersistence {
    readonly key = "grimfight:adventure:expedition" + (previewMode() ? ":preview:" + previewMode() : "")
    constructor(
        private catalog: Catalog,
        private store: Pick<Storage, "getItem" | "setItem" | "removeItem"> = localStorage,
    ) {}
    read(): Save | undefined {
        const raw = this.store.getItem(this.key)
        if (!raw) return
        const data = JSON.parse(raw)
        if (data?.ended === true) return
        return validate(data, this.catalog)
    }
    write(previous: Save | undefined, next?: Save) {
        const current = this.read()
        if (current?.id !== previous?.id || current?.revision !== previous?.revision) throw Error("Outra aba alterou a expedição.")
        if (next) {
            validate(next, this.catalog)
            if (next.revision !== (previous?.revision ?? 0) + 1 || (previous && next.id !== previous.id)) throw Error("Revisão inválida")
            const encoded = JSON.stringify(next)
            this.store.setItem(this.key, encoded)
            if (this.store.getItem(this.key) !== encoded) throw Error("Gravação não confirmada.")
        } else if (previous) {
            try {
                this.store.setItem(this.key, JSON.stringify({ ended: true, id: previous.id }))
            } catch {
                this.store.removeItem(this.key)
            }
        }
    }
    discard(expected: Save | "invalid") {
        if (expected !== "invalid") return this.write(expected)
        let current: Save | undefined
        try {
            current = this.read()
        } catch {
            return this.store.removeItem(this.key)
        }
        if (current) throw Error("Outra aba recuperou uma expedição.")
    }
}

// The pilot is unique within the expedition. Transport ids only address the current scene.
export class AdventureRoster {
    readonly dismissed: Wallet["equipped"] = []
    private identity?: string
    get id() {
        return this.saved?.id ?? (this.identity ??= nonce(16))
    }
    seats: Seat[] = []
    constructor(public saved?: Save) {
        this.seats = structuredClone(saved?.seats ?? [])
    }
    seat(hero: Pilot) {
        let seat = this.seats.find((p) => p.hero === hero)
        if (!seat) {
            seat = { hero, token: nonce(16), wallet: { playerId: hero, gold: 0, inventory: [], equipped: [] } }
            this.seats.push(seat)
        }
        return seat
    }
    snapshot(config: Config, members: Recruit[]): Save {
        return {
            version: 1,
            generator: 1,
            id: this.id,
            revision: (this.saved?.revision ?? 0) + 1,
            date: Date.now(),
            config,
            members,
            seats: structuredClone(this.seats),
        }
    }
}
