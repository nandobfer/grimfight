import type { Creature } from "../../creature/Creature"
import { SkeletonCryomancer } from "../../creature/monsters/SkeletonCryomancer"
import { adventureCryomancerMana, cryomancerBlizzard } from "../MonsterAttacks/CryomancerBlizzardBalance"
import type { Strike } from "./Expedition/AdventureStrike"
import { facingFromAngle } from "../../creature/components/CreatureFacing"
import { RNG } from "../../tools/RNG"
import { bodyExtentsOf } from "../Movement/ArenaBounds"
import { AdventureCombat } from "./AdventureController"
import type { AdventureEncounter } from "./AdventureEncounter"
import { AdventureEnemyBehavior } from "./AdventureEnemyBehavior"
import type { AdventureEnemySimulation } from "./AdventureEnemySimulation"
import { reachable } from "./AdventureTargeting"
import { training, type Point } from "./AdventureTypes"
import type { Spawn } from "./Dungeon/DungeonEncounters"
import { distance, type DungeonNavigation } from "./Dungeon/DungeonNavigation"
import { DungeonOccupancy } from "./Dungeon/DungeonOccupancy"
import { tile } from "./Dungeon/DungeonGenerator"
import { AdventureSpeciesAbility } from "./AdventureSpeciesAbility"
import { approachDistance, settled } from "./AdventureApproach"
import { bind } from "../../objects/StatusEffect/WoodlandBind"
import { guardsRaised, permittedGuard } from '../MonsterAttacks/EnemyGuards'

export class AdventureEnemy extends AdventureCombat {
    eligibleForTide(tracked: boolean) {
        const state = this.behavior.state
        return this.group.band !== "far" && (state === "combat" || state === "pursuit" || (tracked && state === "search"))
    }
    readonly behavior = new AdventureEnemyBehavior()
    get encounterGroup() { return this.group.agents[0]?.spawn.id }
    get engaged() { return this.behavior.state === "combat" || this.behavior.state === "pursuit" }
    private readonly occupancy = new DungeonOccupancy()
    private readonly rng: RNG
    private next = 0
    private rest = 0
    private revision = -1
    private waypoint?: Point
    private patrol?: Point
    private cell = -1
    private within = true
    /** Hero this enemy settled on: it holds position while that hero stays in attack range. */
    private settledOn?: Creature
    private retreating = false
    /** The strike in progress ran while closing in: its facing is kept until it ends. */
    private closingStrike = false
    private readonly ability: AdventureSpeciesAbility
    /** Saved Nevasca waiting for the actions phase of the resume. */
    private deferred?: Strike
    /** The area this enemy announced: its timed special or the Cryomancer's Nevasca. */
    get warning(): Strike | undefined {
        return this.ability.warning ?? this.blizzard?.warning ?? this.deferred
    }
    set warning(s: Strike | undefined) {
        this.ability.warning = s
    }
    /** The Cryomancer casts its Nevasca by mana; the other timed specials keep their clock. */
    private get blizzard() {
        return this.actor instanceof SkeletonCryomancer ? this.actor.blizzard : undefined
    }
    /**
     * The Nevasca is allowed on the hero it sees within the ability's own reach (a little beyond
     * the basic attack), never while returning home or while another area of the group is up.
     */
    override canCast() {
        if (this.actor.name === 'skeleton_necromancer') {
            const u = this.actor
            return !u.master && this.group.band !== 'far' && super.canCast() &&
                permittedGuard(u.name,'skeleton',guardsRaised.get(u) ?? 0,this.group.agents.filter(a=>a.actor.master===u && a.actor.active).length)
        }
        if (AdventureSpeciesAbility.supports(this.actor.name)) return false
        if (!this.blizzard) return super.canCast()
        const { actor: u, hero, group, behavior } = this
        // A pull (Silvia) moves the Cryomancer by tween while it is move-locked: the cast waits for the landing.
        if (!this.ready || u.manaLocked || u.moveLocked || group.band === "far") return false
        if (behavior.state !== "combat" && behavior.state !== "pursuit") return false
        if (hero.control?.local?.(u) === false || !this.local(hero) || !reachable(u, hero, cryomancerBlizzard.reach, this.walls)) return false
        if (group.agents.some((a) => a !== this && a.actor.active && a.warning)) return false
        u.target = hero
        return true
    }
    /** The Cryomancer only builds mana while it fights a hero. */
    canGainMana() {
        return !this.blizzard || (this.behavior.state === "combat" && this.group.band !== "far" && this.encounter.phase === "playing")
    }
    /** A full bar casts before a new basic attack starts. */
    private castBlizzard() {
        const u = this.actor
        const blizzard = this.blizzard
        if (!blizzard || u.maxMana <= 0 || u.mana < u.maxMana || u.attacking || u.casting) return false
        u.startCastingAbility()
        return blizzard.active
    }
    private special(now: number, seen: boolean, d: number) {
        const blocked = this.behavior.state === "return" || this.group.agents.some((a) => a.actor.active && a.warning)
        return this.ability.step(now, seen, d, this.hero, this.party ?? [this.hero], !this.ability.warning && blocked)
    }
    snapshot(now: number) {
        return {
            ...this.ability.snapshot(now),
            warning: structuredClone(this.warning),
            behavior: this.behavior.snapshot(now),
            rest: Math.max(0, this.rest - now),
            patrol: this.patrol,
            band: this.group.band,
            rng: this.rng.state,
            provoked: this.provoked !== undefined && this.actor.target === this.provoked,
        }
    }
    resume(s: ReturnType<AdventureEnemy["snapshot"]>, now: number) {
        this.invalidate()
        this.rng.restore(s.rng)
        this.ability.resume(s, now)
        this.blizzard?.cancel()
        // The Nevasca resumes with the actions, after the combat is on; its legacy cooldown is unused.
        this.deferred = undefined
        if (this.blizzard) {
            this.deferred = this.ability.warning
            this.ability.cancel()
        }
        this.group.band = s.band
        this.behavior.resume(s.behavior, now)
        this.rest = now + s.rest
        this.patrol = s.patrol
        if (this.actor.target) this.hero = this.actor.target
        this.provoked = s.provoked ? this.actor.target : undefined
    }
    /** Restores a saved Nevasca: same circle and time left, without spending mana again. */
    resumeActions() {
        const warning = this.deferred
        this.deferred = undefined
        if (warning) this.blizzard?.resume(warning)
        else if(this.ability.warning) this.ability.replay()
    }
    constructor(
        readonly actor: Creature,
        encounter: AdventureEncounter,
        private hero: Creature,
        private nav: DungeonNavigation,
        readonly spawn: Spawn,
        private group: AdventureEnemySimulation,
        private party?: readonly Creature[],
    ) {
        super(actor, encounter, nav.geo)
        this.rng = new RNG(spawn.seed)
        group.agents.push(this)
        this.ability = new AdventureSpeciesAbility(actor, nav, (a, b) => this.clearLine(a, b), bind)
        if (actor instanceof SkeletonCryomancer) {
            const mana = adventureCryomancerMana
            Object.assign(actor, mana, { maxMana: mana.baseMaxMana, manaPerSecond: mana.baseManaPerSecond, manaPerAttack: mana.baseManaPerAttack })
        }
        const interrupt = () => {
            this.deferred = undefined
        }
        actor.on("frozen", interrupt).on("died", interrupt)
        actor.once("destroy", () => actor.off("frozen", interrupt).off("died", interrupt))
        if (actor.name === 'slime') {
            const split = (clone: Creature) => this.adoptHalf(clone)
            actor.on('split',split)
            actor.once('destroy', () => actor.off('split',split))
        }
    }
    /** Every half patrols with the original group. Only the original spawn owns a reward. */
    adoptHalf(clone: Creature, savedId?: string) {
        const root = this.spawn.id.replace(/^half:(\d+:\d+):\d+$/, '$1')
        const prefix = `half:${root}:`
        const serial = 1 + this.group.agents.filter(a => a.spawn.id.startsWith(prefix)).length
        const id = savedId ?? prefix + serial
        clone.id = id
        clone.disableInteractive()
        if (!savedId && !this.nav.clear(this.actor,clone,bodyExtentsOf(clone))) clone.teleportTo(this.actor.x,this.actor.y)
        clone.control = new AdventureEnemy(clone,this.encounter,this.hero,this.nav,{...this.spawn,id},this.group,this.party)
        this.group.onSplit?.(clone)
    }
    invalidate() {
        this.next = 0
        this.settledOn = undefined
        this.waypoint = undefined
        this.cell = -1
    }
    guardClear(guard: Creature, point: Point) {
        return this.nav.clear(this.actor,point,bodyExtentsOf(guard))
    }
    adoptGuard(guard: Creature) {
        const master = this.actor
        const serial = (guardsRaised.get(master) ?? 0) + 1
        const id = `guard:${this.spawn.id}:${serial}`
        guard.id = id
        guard.disableInteractive()
        const ai = new AdventureEnemy(guard,this.encounter,this.hero,this.nav,{...this.spawn,id},this.group,this.party)
        guard.control = ai
        const remove = () => guard.destroy(true)
        master.once('died',remove).once('destroy',remove)
        guard.once('destroy',()=>{
            master.off('died',remove).off('destroy',remove)
            const index = this.group.agents.indexOf(ai)
            if (index >= 0) this.group.agents.splice(index,1)
        })
    }
    protected override eligible(t: Creature) {
        return this.behavior.state === "combat" && reachable(this.unit, t, this.unit.calculateAttackRange(), this.walls)
    }
    private stop() {
        const u = this.unit
        if (u.moving) u.stopMoving()
        if (!u.attacking && !u.casting && !u.frozen) u.idle()
    }
    private provoked?:Creature
    provoke(source:Creature){this.provoked=source}
    override decide() {
        if (this.unit.rooted) this.unit.stopMoving()
        if(this.provoked&&this.local(this.provoked)&&this.party?.includes(this.provoked))this.hero=this.provoked
        else this.provoked=undefined
        if (!this.provoked&&this.party && this.group.band !== "far" && (this.party.length>1||!this.party.includes(this.hero)||!reachable(this.unit, this.hero, training.detection, this.walls))) {
            let nearest = Infinity
            for (const p of this.party) {
                if (p.control?.local && !p.control.local(this.unit)) continue
                const d = distance(this.unit, p)
                if (d < nearest && reachable(this.unit, p, training.detection, this.walls)) {
                    this.hero = p
                    nearest = d
                }
            }
        }
        const { unit: u, hero, behavior: b, nav, spawn, group } = this
        const now = u.scene.combatClock.nowMs
        if (group.band === "far" || u.health <= 0 || this.encounter.phase !== "playing") this.blizzard?.cancel()
        // The Nevasca holds the caster, its target and its pose until the impact.
        else if (this.blizzard?.active) {
            if (u.moving) u.stopMoving()
            return
        }
        if (group.band === "far" || u.health <= 0 || u.casting || u.frozen || this.encounter.phase !== "playing") {
            this.ability.cancel()
            u.target = undefined
            if (u.moving) this.stop()
            return
        }
        if (
            group.band === "middle" &&
            now < this.next &&
            this.revision === nav.geo.revision &&
            !u.moveLocked &&
            !u.rooted &&
            !u.attacking &&
            this.waypoint &&
            distance(u, this.waypoint) > 36
        )
            return
        const e = bodyExtentsOf(u),
            cell = nav.cell(u)
        if (cell !== this.cell || this.revision !== nav.geo.revision) {
            this.within = nav.route(spawn.origin, u, e, training.territory).reached
            this.cell = cell
            if (this.revision !== nav.geo.revision) {
                this.next = 0
                this.waypoint = undefined
                this.revision = nav.geo.revision
            }
        }
        const seen = hero.control?.local?.(u) !== false && reachable(u, hero, training.detection, this.walls)
        const range = u.calculateAttackRange(),
            d = distance(u, hero)
        const previous = b.state
        const homeDistance = distance(u, spawn.origin)
        b.step(now, seen ? hero : undefined, d <= range, homeDistance < 10, this.within && (!spawn.leash || homeDistance <= spawn.leash))
        if (this.special(now, seen, d) || (seen && this.castBlizzard())) return
        if (previous === "patrol" && seen && b.state !== "return") {
            for (const a of group.agents)
                if (
                    a !== this &&
                    a.actor.active &&
                    a.behavior.state === "patrol" &&
                    distance(u, a.actor) < training.detection &&
                    this.clearLine(u, a.actor)
                )
                    a.behavior.remember(hero, now)
        }
        u.target = b.state === "combat" ? hero : undefined
        if (previous !== b.state) {
            this.next = this.rest = 0
            this.waypoint = undefined
        }
        // In range but short of the stop point: strike while closing the remaining gap.
        let closing = false
        if (b.state !== "combat") this.settledOn = undefined
        else {
            const stop = approachDistance(range, range <= tile, training.approach)
            // Arrival is recorded only by reaching the stop point; a movement lock just pauses the approach.
            const arrived = settled(d, range, stop, this.settledOn === hero)
            this.settledOn = arrived ? hero : undefined
            closing = !(arrived || u.moveLocked || u.rooted)
        }
        if (!u.attacking) this.closingStrike = false
        if (u.rooted || u.moveLocked || (u.attacking && !closing)) {
            u.stopMoving()
            if (u.target) {
                // A strike that ran while closing keeps the facing it started with until it ends.
                if (!(u.attacking && this.closingStrike)) u.updateFacingDirection()
                u.startAttack()
            }
            return
        }
        let goal: Point = b.last
        if (b.state === "pursuit" && range <= tile && d < tile * 2 && group.agents.length > 1) {
            const angle =
                Math.atan2(u.y - hero.y, u.x - hero.x) + (group.agents.indexOf(this) - 0.5) * (u.name === "forest_wolf" ? 1.65 : 0.65)
            const slot = { x: hero.x + Math.cos(angle) * range * 0.85, y: hero.y + Math.sin(angle) * range * 0.85 }
            if (nav.clear(u, slot, e) && this.clearLine(slot, hero)) goal = slot
        }
        const wasRetreating = this.retreating
        this.retreating = false
        if (b.state === "combat" && closing) {
            // A strike in progress while closing keeps the facing it started with.
            if (!u.attacking) u.updateFacingDirection()
            u.startAttack()
            if (u.attacking) this.closingStrike = true
        } else if (b.state === "combat") {
            u.updateFacingDirection()
            const retreat = { x: u.x + (u.x - hero.x) * 0.5, y: u.y + (u.y - hero.y) * 0.5 }
            if (
                range <= tile ||
                d >= range * training.kite ||
                d < 1 ||
                (spawn.leash && distance(retreat, spawn.origin) > spawn.leash) ||
                !nav.clear(u, retreat, e) ||
                !this.clearLine(retreat, hero)
            ) {
                u.stopMoving()
                u.startAttack()
                return
            }
            goal = retreat
            this.retreating = true
            // The approach route still points at the hero: drop it before backing away.
            if (!wasRetreating) {
                this.next = 0
                this.waypoint = undefined
            }
        } else if (b.state === "return") goal = spawn.origin
        else if (b.state === "patrol") {
            if (now < this.rest) return this.stop()
            if (this.patrol && distance(u, this.patrol) < 9) {
                this.patrol = undefined
                this.rest = now + 300 + this.rng.int(900)
                return this.stop()
            }
            goal = this.patrol ??= spawn.patrol[this.rng.int(spawn.patrol.length)]
        } else if (b.state === "search" && distance(u, goal) < 9) return this.stop()
        if (this.occupancy.stalled(u, now)) {
            this.next = 0
            // Blocked while closing in: strike from here instead of giving up the fight.
            if (closing) {
                this.settledOn = hero
                return this.stop()
            }
            if (this.occupancy.failures >= 3) {
                if (b.state === "patrol") this.patrol = undefined
                else b.state = "return"
                this.occupancy.failures = 0
                return this.stop()
            }
        }
        if (now >= this.next || (this.waypoint && distance(u, this.waypoint) < 8)) {
            this.next = now + (group.band === "middle" ? 550 : 125) + this.rng.int(55)
            this.waypoint = undefined
            if (nav.clear(u, goal, e)) this.waypoint = goal
            else {
                const route = nav.route(u, goal, e, training.territory * 2)
                for (const p of route.path) {
                    if (!nav.clear(u, p, e)) break
                    this.waypoint = p
                }
            }
        }
        const target = this.waypoint
        if (!target || distance(u, target) < 2) return this.stop()
        const steer = this.occupancy.steer(u, target)
        if (steer === u) return this.stop()
        const point = nav.clear(u, steer, e) ? steer : target
        const angle = Math.atan2(point.y - u.y, point.x - u.x)
        const speed =
            Math.min(u.speed * training.speedFactor, hero.speed * training.speedFactor * training.chaseCap) *
            (b.state === "patrol" ? training.patrolFactor : 1)
        u.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed)
        u.moving = true
        u.emit("move", u)
        // A strike in progress keeps its facing and frames while the unit closes in.
        if (u.attacking) return
        u.facing = facingFromAngle(angle)
        u.animator.walk()
    }
}
