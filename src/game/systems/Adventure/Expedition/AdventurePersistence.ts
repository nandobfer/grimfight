import { gameStorage } from '../../../../platform/gameStorage'
import { capacity, humanLimit } from '../Party/PartyLimits'
import { pilots, type Pilot } from "../AdventureTypes"
import { valid, type Config } from "../Dungeon/DungeonGenerator"
import { restore, type Wallet } from "../Economy/AdventureInventory"
import type { Catalog } from "../Economy/AdventureLoot"
import { companions, type Companion } from "../Party/AdventureRecruitment"
import { nonce } from "../Multiplayer/AdventureLobby"
import { beastItemId } from "../Economy/AdventureCombatProgress"
import {validateFloor,type FloorState} from './AdventureFloorState'
import { validBossPlan, type AdventureBossPlan } from './AdventureBossPlan'

import { entryProgress, validExperience, type Experience } from './AdventureExperience'
import {stances,type Stance} from '../Heroes/AdventureA08'
/** `experience` is the companion's own progress; `earned` only survives in checkpoints written before GRI-232. */
export type Recruit = { stance?:Stance; name: Companion; serial: number; owner: Pilot; experience?: Experience; earned?: number; equipped?: Wallet["equipped"] }
export type Seat = { stance?:Stance; hero: Pilot; token: string; wallet: Wallet }
import type {RoyalShadow} from '../../../creature/classes/serginho/RoyalGuard'
import {validGuard} from '../../../creature/classes/serginho/ShadowState'
import {monsterNames} from '../../../creature/monsters/MonsterRoster'
export function validRoyal(value:unknown,catalog:Catalog){
    return validGuard(value,n=>monsterNames.some(k=>k===n),k=>[...catalog.components(),...catalog.completed(),...catalog.artifacts?.()??[]].includes(k))
}
export type Save = {
    guards?:Record<string,RoyalShadow[]>
    goldRemainder?: number
    experience?: Experience
    /** 3 adds the procedural boss of `config.floor` (GRI-226); 1 and 2 keep the theme's fixed boss. */
    version: 1 | 2 | 3
    generator: 1 | 2
    boss?: AdventureBossPlan
    floor?: FloorState
    id: string
    revision: number
    date: number
    config: Config
    seats: Seat[]
    members: Recruit[]
    returns?: Wallet["equipped"]
    spent?: string[]
}
export function checkpointSources(s: Save) {
    const ids = new Set<string>()
    const items = [
        ...s.seats.flatMap(({ wallet }) => [...wallet.inventory, ...wallet.equipped]),
        ...s.members.flatMap((m) => m.equipped ?? []),
        ...(Array.isArray(s.returns) ? s.returns : []),
        ...(s.floor?.economy.queue??[]),
        ...(s.floor?.economy.market.ground.flatMap(d=>d.kind==='item'?[d.item]:[])??[]),
    ]
    for (const item of items) {
        ids.add(item.id)
        if (item.key === "thiefsgloves") {
            ids.add(`${item.id}~0`)
            ids.add(`${item.id}~1`)
        }
    }
    // Include unequipped sources too: re-equipping on this floor must not rearm a slot.
    const owners = [
        ...s.seats.filter(seat => seat.hero === "silvano" || s.floor?.actors.some(a => a.id === seat.hero && a.name === "silvano")).map(seat => seat.hero),
        ...s.members.filter(m => m.name === "silvano").map(m => `npc:${m.serial}`),
    ]
    if (owners.length) for (const source of [...ids]) for (const owner of owners) {
        ids.add(beastItemId(owner, 0, source))
        ids.add(beastItemId(owner, 1, source))
    }
    return ids
}
/** The hero fell on the saved floor and needs a living ally to be revived. */
export function heroFallen(save: Save, hero = save.seats[0].hero) {
    const actor = save.floor?.actors.find((a) => a.id === hero)
    return !!actor && !actor.combat?.revival && (!actor.active || actor.health <= 0)
}
/**
 * Reading boundary for older checkpoints: the Cryomancer's Frost Barrage no longer exists, so its
 * pending shards are dropped before the current format is validated (basic ice shards stay).
 */
export function upgradeLegacy<T>(data: T): T {
    const floor = (data as { floor?: { shots?: unknown } } | null)?.floor
    if (floor && Array.isArray(floor.shots)) floor.shots = floor.shots.filter((shot) => (shot as { kind?: unknown })?.kind !== "barrage")
    return data
}
export const previewMode = () => new URLSearchParams(globalThis.location?.search).get("preview")
export function validate(s: Save, catalog: Catalog) {
    if (
        !((s.version===1&&s.generator===1)||(s.version===2&&s.generator===2)||(s.version===3&&s.generator===2)) ||
        !valid(s.config) ||
        (s.version===3 ? !validBossPlan(s.config, s.boss) : s.boss !== undefined) ||
        (s.experience !== undefined && !validExperience(s.experience)) ||
        !Number.isSafeInteger(s.config.floor + 1) ||
        !Number.isSafeInteger(s.revision) ||
        s.revision < 1 ||
        !Number.isSafeInteger(s.date) ||
        !/^([A-F0-9]{32})$/.test(s.id) ||
        !Array.isArray(s.seats) ||
        !Array.isArray(s.members) ||
        [...s.seats,...s.members].some(p=>p.stance!==undefined&&!stances.includes(p.stance))||
        s.members.length >= capacity ||
        (s.goldRemainder !== undefined && (!Number.isInteger(s.goldRemainder) || s.goldRemainder < 0 || s.goldRemainder >= humanLimit)) ||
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
                (m.earned !== undefined && (!Number.isSafeInteger(m.earned) || m.earned < 0 || m.earned > (s.experience?.total ?? 0))) ||
                (m.experience !== undefined && (!validExperience(m.experience) || m.experience.total > (s.experience?.total ?? 0))) ||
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
    if(s.guards)for(const [id,g] of Object.entries(s.guards)){
        const owner=s.seats.find(p=>p.hero===id)?.hero??s.members.find(m=>`npc:${m.serial}`===id)?.name
        if(owner!=='serginho'||!validRoyal(g,catalog))throw Error('Guarda Real inválida')
    }
    if(s.floor!==undefined)validateFloor(s,catalog,seen)
    if (s.spent !== undefined) {
        const sources = checkpointSources(s)
        if (!Array.isArray(s.spent) || new Set(s.spent).size !== s.spent.length || s.spent.some((id) => !sources.has(id)))
            throw Error("Consumos inválidos")
    }
    return s
}
export class AdventurePersistence {
    private confirmed?:{raw:string;id:string;revision:number}
    readonly key = "grimfight:adventure:expedition" + (previewMode() ? ":preview:" + previewMode() : "")
    constructor(
        private catalog: Catalog,
        private store: Pick<Storage, "getItem" | "setItem" | "removeItem"> = gameStorage(),
    ) {}
    read(): Save | undefined {
        const raw = this.store.getItem(this.key)
        if (!raw) return
        const data = JSON.parse(raw)
        if (data?.ended === true) return
        return validate(upgradeLegacy(data), this.catalog)
    }
    write(previous: Save | undefined, next?: Save) {
        const raw=this.store.getItem(this.key)
        const current=this.confirmed?.raw===raw?this.confirmed:this.read()
        if (current?.id !== previous?.id || current?.revision !== previous?.revision) throw Error("Outra aba alterou a expedição.")
        if (next) {
            validate(next, this.catalog)
            if (next.revision !== (previous?.revision ?? 0) + 1 || (previous && next.id !== previous.id)) throw Error("Revisão inválida")
            const encoded = JSON.stringify(next)
            this.store.setItem(this.key, encoded)
            if (this.store.getItem(this.key) !== encoded) throw Error("Gravação não confirmada.")
            this.confirmed={raw:encoded,id:next.id,revision:next.revision}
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
    /** NPCs chosen in the lobby for a new expedition, in slot order. Only a party without a saved checkpoint enlists them. */
    lineup: Companion[] = []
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
    consume(id: string, catalog: Catalog, storage?: AdventurePersistence) {
        const saved = this.saved
        if (!saved || saved.spent?.includes(id) || !checkpointSources(saved).has(id)) return
        const next = {...saved, revision: saved.revision + 1, spent: [...(saved.spent ?? []), id]}
        ;(storage ?? new AdventurePersistence(catalog)).write(saved, next)
        this.saved = next
    }
    snapshot(config: Config, members: Recruit[], experience = entryProgress(this.saved)): Save {
        return {
            experience: { ...experience },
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
