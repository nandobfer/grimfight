import type { Creature } from "../../../creature/Creature"
import { MonsterRegistry } from "../../../creature/monsters/MonsterRegistry"
import { Slime } from "../../../creature/monsters/Slime"
import type { Game } from "../../../scenes/Game"
import { bodyExtentsOf } from "../../Movement/ArenaBounds"
import type { AdventureEncounter } from "../AdventureEncounter"
import type { Point } from "../AdventureTypes"
import type { DungeonNavigation } from "../Dungeon/DungeonNavigation"
import type { BindKind } from "./AdventureBalance"
import type { Strike } from "./AdventureStrike"
import { AdventureBoss, BossRotation, type BossPattern } from "./AdventureBoss"

export type LineageState = { generation: number; scale: number; maxHealth: number }
export type MinionState = { baseScale: number; species?: { warning?: Strike; cooldown: number } }
export type BossGroupState = { carrier: string; max: number; serial: number }

/**
 * Every creature of one boss encounter behind the logical id `king`: the lineage that
 * shares the procedural rotation and the health bar (the boss and its Slime halves), and
 * the enemy summons that fight beside it without counting toward the victory.
 */
export class AdventureBossGroup {
    readonly rotation: BossRotation
    readonly lineage: Creature[] = []
    readonly minions: Creature[] = []
    private readonly ids = new Map<Creature, string>()
    private serial = 0
    private pool = 0
    private settled = false
    center?: Point
    onJoin?: (u: Creature) => void
    onLeave?: (u: Creature) => void
    onDefeated?: () => void
    constructor(
        private readonly game: Game,
        readonly king: Creature,
        private readonly encounter: AdventureEncounter,
        private readonly nav: DungeonNavigation,
        pattern: BossPattern,
        private readonly controlHit: (user: Creature, target: Creature, kind: BindKind) => void,
        private readonly native: boolean,
    ) {
        this.rotation = new BossRotation(king, pattern)
        this.rotation.vitality = () => this.vitality()
        this.rotation.onEnrage = () => {
            for (const u of this.lineage) if (u.active) u.setTint(0x72faff)
        }
        this.ids.set(king, "king")
        this.join(king)
    }
    get boss() {
        return this.king.control as AdventureBoss
    }
    idOf(u: Creature) {
        return this.ids.get(u)
    }
    /** Lineage and summons other than the original boss, with their stable ids. */
    extras() {
        return [...this.ids].filter(([u]) => u !== this.king && !!u.scene)
    }
    private control(u: Creature, rotation: BossRotation, summoned = false) {
        const c = new AdventureBoss(u, this.encounter, this.nav.geo, rotation.pattern, this.nav, this.controlHit, {
            rotation,
            native: this.native || summoned,
            summoned,
        })
        if (this.center) c.center = this.center
        u.control = c
        return c
    }
    private join(u: Creature) {
        if (!this.lineage.includes(u)) this.lineage.push(u)
        if (u !== this.king || !u.control) this.control(u, this.rotation)
        u.disableInteractive()
        if (u instanceof Slime) u.on("split", this.split)
        // `died` carries no argument: bind the body that fell.
        const died = () => this.died(u)
        u.on("died", died)
        u.once("destroy", () => {
            u.off("died", died)
            if (u instanceof Slime) u.off("split", this.split)
        })
        this.onJoin?.(u)
    }
    private split = (clone: Slime, parent: Slime) => {
        // The Tower spawn only knows the arena box: keep the half out of dungeon walls.
        if (!this.nav.clear(clone, clone, bodyExtentsOf(clone))) clone.teleportTo(parent.x, parent.y)
        clone.id = `king:slime:${++this.serial}`
        this.ids.set(clone, clone.id)
        this.pool += clone.maxHealth
        this.join(clone)
        clone.hud?.placeAbove(30 * clone.baseScale, 40 * clone.baseScale)
        if (this.rotation.enraged) clone.setTint(0x72faff)
    }
    /** An enemy summon of the boss: its own controller, gone with its master. */
    adopt(u: Creature, id = `king:summon:${++this.serial}`) {
        const master = u.master!
        if (!this.nav.clear(u, u, bodyExtentsOf(u))) u.teleportTo(master.x, master.y)
        u.id = id
        this.ids.set(u, id)
        this.minions.push(u)
        this.control(u, new BossRotation(master, this.rotation.pattern), true)
        u.disableInteractive()
        const remove = () => this.dismiss(u)
        master.once("died", remove).once("destroy", remove)
        u.once("destroy", () => {
            master.off("died", remove).off("destroy", remove)
            const i = this.minions.indexOf(u)
            if (i >= 0) this.minions.splice(i, 1)
            this.ids.delete(u)
        })
        this.onJoin?.(u)
    }
    private dismiss(u: Creature) {
        const i = this.minions.indexOf(u)
        if (i < 0) return
        this.minions.splice(i, 1)
        this.onLeave?.(u)
        u.destroy(true)
    }
    /** Summons leave with the encounter; the lineage bodies stay where they fell. */
    finish() {
        for (const u of [...this.minions]) this.dismiss(u)
    }
    begin() {
        this.pool = this.king.maxHealth
        this.settled = false
    }
    alive() {
        return this.lineage.some((u) => u.active && u.health > 0)
    }
    vitality() {
        let health = 0
        for (const u of this.lineage) if (u.active && u.health > 0) health += u.health
        return { health, max: Math.max(this.pool, health, 1) }
    }
    /** True only for the death that ends the encounter: the last living body of the lineage. */
    final(u: Creature) {
        return this.lineage.includes(u) && !u.active && u.health <= 0 && !this.alive()
    }
    private died(u: Creature) {
        const control = u.control instanceof AdventureBoss ? u.control : undefined
        control?.release()
        if (this.rotation.carrier === u) {
            // The earliest surviving half inherits the rotation: sequence, fury and recovery stay.
            const next = this.lineage.find((m) => m.active && m.health > 0)
            if (next) {
                this.rotation.carrier = next
                this.rotation.strike = undefined
            }
        }
        if (!this.alive() && !this.settled) {
            this.settled = true
            this.finish()
            this.onDefeated?.()
        }
    }
    snapshot(): BossGroupState {
        return { carrier: this.ids.get(this.rotation.carrier) ?? "king", max: this.pool, serial: this.serial }
    }
    lineageState(u: Creature): LineageState | undefined {
        if (!(u instanceof Slime) || !this.lineage.includes(u)) return
        return { generation: u.splitGeneration, scale: u.baseScale, maxHealth: u.maxHealth }
    }
    /** After the resumed actors are idled: a summon in the middle of its warning casts again. */
    replayMinions() {
        for (const u of this.minions) (u.control as AdventureBoss | undefined)?.replaySpecies()
    }
    minionState(u: Creature): MinionState | undefined {
        if (!this.minions.includes(u)) return
        const species = (u.control as AdventureBoss | undefined)?.speciesState()
        return { baseScale: u.baseScale, ...(species ? { species } : {}) }
    }
    /**
     * The original Slime body split too: its size and generation come back and it stays the
     * original. Runs after its saved bases, since a stat refresh resets an original Slime.
     */
    restoreOriginal(lineage?: LineageState) {
        if (!lineage || !(this.king instanceof Slime)) return
        this.king.restoreSplit(lineage.generation, lineage.scale, lineage.maxHealth, false)
        this.king.hud?.placeAbove(30 * this.king.baseScale, 40 * this.king.baseScale)
    }
    /** Recreates saved halves and summons before their actor states are applied. */
    restore(actors: readonly { id: string; name: string; x: number; y: number; lineage?: LineageState; minion?: MinionState }[], s?: BossGroupState) {
        for (const a of actors) {
            if (a.id === "king") continue
            if (a.lineage && this.king instanceof Slime) {
                const clone = MonsterRegistry.create("slime", this.game) as Slime
                for (const stat of ["baseAttackSpeed", "baseAttackRange", "baseMaxMana", "baseManaPerSecond", "baseManaPerAttack", "baseArmor", "baseSpeed"] as const)
                    clone[stat] = this.king[stat]
                clone.id = a.id
                this.game.enemyTeam.add(clone)
                clone.refreshStats()
                clone.restoreSplit(a.lineage.generation, a.lineage.scale, a.lineage.maxHealth)
                clone.teleportTo(a.x, a.y)
                this.ids.set(clone, a.id)
                this.join(clone)
                clone.hud?.placeAbove(30 * clone.baseScale, 40 * clone.baseScale)
            } else if (a.minion) {
                const u = MonsterRegistry.create(a.name, this.game)
                u.master = this.king
                u.id = a.id
                this.game.enemyTeam.minions.add(u)
                u.baseScale = a.minion.baseScale
                u.reset()
                if (!this.nav.clear(a, a, bodyExtentsOf(u))) {
                    u.destroy(true)
                    continue
                }
                u.teleportTo(a.x, a.y)
                this.adopt(u, a.id)
                if (a.minion.species) (u.control as AdventureBoss).resumeSpecies(a.minion.species)
            }
        }
        if (!s) return
        this.serial = s.serial
        this.pool = s.max
        const carrier = [...this.ids].find(([, id]) => id === s.carrier)?.[0]
        if (carrier && this.lineage.includes(carrier)) this.rotation.carrier = carrier
    }
}
