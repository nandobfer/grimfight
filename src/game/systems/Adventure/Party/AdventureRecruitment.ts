import { stream } from "../Economy/AdventureLoot"
import type { Config } from "../Dungeon/DungeonGenerator"

import { melee } from '../Heroes/AdventureA08'
import { ranged } from '../Heroes/AdventureA09'
import { specialists } from '../Heroes/AdventureA10'
import { pioneers } from "../AdventureTypes"
/** Heroes the recruitment offer draws from, in the order its seeded draw depends on. */
export const recruitable = [...new Set(["arthas", "vania", "yue", "grok", ...melee,...ranged,...specialists] as const)]
/** Every hero that can join the party as an NPC: the recruitable ones plus the pioneers picked in the lobby. */
export const companions = [...new Set([...recruitable, ...pioneers])]
export type Companion = (typeof companions)[number]
import { capacity } from './PartyLimits'
export { capacity }
export type Membership = { name: string; comp: string[] }
export function candidates(humans: string[], traits: Membership[]) {
    const shared = traits.map((t) => ({ ...t, heroes: humans.filter((h) => t.comp.includes(h)) })).filter((t) => t.heroes.length)
    return recruitable
        .map((name) => {
            const reasons = shared.filter((t) => t.comp.includes(name))
            return { name, reasons, priority: Math.max(0, ...reasons.map((t) => t.heroes.length)) }
        })
        .filter((c) => c.priority > 0 && !humans.includes(c.name))
}
export function draw(config: Config, humans: string[], existing: string[], traits: Membership[], round = 0) {
    const pool = candidates(humans, traits)
    const fresh = pool.filter((c) => !existing.includes(c.name))
    const eligible = fresh.length ? fresh : pool
    if (!eligible.length) return
    const best = Math.max(...eligible.map((c) => c.priority))
    return stream(config, "recruit:" + round).pick(eligible.filter((c) => c.priority === best)).name
}

export class AdventureRecruitment {
    revision = 0
    offer?: Companion
    get key() {
        return `recruit:${this.revision}`
    }
    set(offer?: Companion) {
        this.offer = offer
        this.revision++
    }
    decide(key: string, choice: string, humans: number, ids: string[], join: (name: Companion, replace?: string) => boolean) {
        if (!this.offer || key !== this.key) return false
        if (choice !== "decline") {
            const replace = choice === "accept" ? undefined : choice
            if (replace === undefined ? humans + ids.length >= capacity : !ids.includes(replace)) return false
            if (!join(this.offer, replace)) return false
        }
        this.set()
        return true
    }
}

import { heroFactor } from "../Expedition/AdventureBalance"
type Levelled = { level: number; advanceProfile(): void; setAdventureLevel?(level: number, factor: number): void }
/** Heroes follow the party level; each companion follows its own progress. Nobody is ever lowered. */
export function advanceParty(level: number, humans: Levelled[], npcs: { unit: Levelled; level: number }[] = []) {
    const all = [...humans.map((unit) => ({ unit, level })), ...npcs]
    const valid = (n: number) => Number.isSafeInteger(n) && n >= 1
    if (!valid(level) || all.some((t) => !valid(t.level) || t.unit.level > t.level)) return false
    for (const { unit: u, level: n } of all) {
        if (u.setAdventureLevel) u.setAdventureLevel(n, heroFactor(n))
        else while (u.level < n) u.advanceProfile()
    }
    return true
}
