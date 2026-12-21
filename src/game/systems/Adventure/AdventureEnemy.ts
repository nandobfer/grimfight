import type { Creature } from "../../creature/Creature"
import { SkeletonCryomancer } from "../../creature/monsters/SkeletonCryomancer"
import { adventureCryomancerMana, cryomancerBlizzard } from "../MonsterAttacks/CryomancerBlizzardBalance"
import type { Strike } from "./Expedition/AdventureStrike"
import { applyStrikeImpact } from "../MonsterAttacks/StrikeResolver"
import { bind } from "../../objects/StatusEffect/WoodlandBind"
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

export class AdventureEnemy extends AdventureCombat {
    readonly behavior = new AdventureEnemyBehavior()
    private readonly occupancy = new DungeonOccupancy()
    private readonly rng: RNG
    private next = 0
    private rest = 0
    private revision = -1
    private waypoint?: Point
    private patrol?: Point
    private cell = -1
    private within = true
    /** Timed special of the wolf, spider and ice elemental (also the warning a guest receives). */
    private timed?: Strike
    /** Saved Nevasca waiting for the actions phase of the resume. */
    private deferred?: Strike
    /** The area this enemy announced: its timed special or the Cryomancer's Nevasca. */
    get warning(): Strike | undefined {
        return this.timed ?? this.blizzard?.warning ?? this.deferred
    }
    set warning(strike: Strike | undefined) {
        this.timed = strike
    }
    private readyAt = 0
    private announcedAt = 0
    /** The Cryomancer casts its Nevasca by mana; the other timed specials keep their clock. */
    private get blizzard() {
        return this.actor instanceof SkeletonCryomancer ? this.actor.blizzard : undefined
    }
    /**
     * The Nevasca is allowed on the hero it sees within the ability's own reach (a little beyond
     * the basic attack), never while returning home or while another area of the group is up.
     */
    override canCast() {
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
        const { actor: u, hero, group, nav } = this
        const wolf = u.name === "forest_wolf",
            web = u.name === "forest_spider",
            ice = u.name === "ice_elemental"
        if (!wolf && !web && !ice) return false
        if (this.warning) {
            const s = this.warning
            u.stopMoving()
            s.remaining = s.duration - (now - this.announcedAt)
            if (s.remaining > 0) return true
            this.warning = undefined
            this.readyAt = now + 3900
            const p = s.points[0]
            if (wolf && !nav.clear(u, p, bodyExtentsOf(u))) return true
            if (wolf) u.teleportTo(p.x, p.y)
            u.idle()
            applyStrikeImpact(u, s, this.party ?? [hero], {
                type: ice ? "cold" : "normal",
                accepts: (t) => t.active && t.health > 0 && !t.isInvulnerable && this.clearLine(u, t),
                roll: () => ({ value: u.attackDamage * 1.3, crit: false }),
                afterHit: wolf ? undefined : (t) => bind(u, t),
            })
            return true
        }
        if (
            !seen ||
            now < this.readyAt ||
            u.attacking ||
            u.moveLocked ||
            d > (wolf ? 142 : ice ? 99 : 195) ||
            this.behavior.state === "return" ||
            group.agents.some((a) => a.actor.active && a.warning)
        )
            return false
        const origin = { x: u.x, y: u.y },
            angle = Math.atan2(hero.y - u.y, hero.x - u.x),
            duration = wolf ? 650 : 1100
        const p = ice ? origin : { x: hero.x, y: hero.y }
        if (wolf && !nav.clear(u, p, bodyExtentsOf(u))) return false
        this.warning = {
            kind: 0,
            name: wolf ? "Bote" : ice ? "Ruptura" : "Teia",
            shape: wolf ? "strip" : "circles",
            origin,
            points: [p],
            angle,
            length: d,
            radius: wolf ? 27 : ice ? 86 : 52,
            duration,
            remaining: duration,
        }
        this.announcedAt = now
        u.stopMoving()
        u.facing = facingFromAngle(angle)
        const key = u.animator.keyFor(wolf ? "attacking1" : "casting")
        if (u.getAnimation(key)) u.play({ key, duration, repeat: 0 })
        return true
    }
    snapshot(now: number) {
        return {
            warning: structuredClone(this.warning),
            cooldown: Math.max(0, this.readyAt - now),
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
        this.readyAt = now + (s.cooldown ?? 0)
        this.blizzard?.cancel()
        this.timed = this.deferred = undefined
        // The Nevasca resumes with the actions, after the combat is on; its legacy cooldown is unused.
        if (this.blizzard) this.deferred = structuredClone(s.warning)
        else this.timed = structuredClone(s.warning)
        if (this.timed) this.announcedAt = now + this.timed.remaining - this.timed.duration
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
        if (actor instanceof SkeletonCryomancer) {
            const mana = adventureCryomancerMana
            Object.assign(actor, mana, { maxMana: mana.baseMaxMana, manaPerSecond: mana.baseManaPerSecond, manaPerAttack: mana.baseManaPerAttack })
        }
        const interrupt = () => {
            this.timed = this.deferred = undefined
        }
        actor.on("frozen", interrupt).on("died", interrupt)
        actor.once("destroy", () => actor.off("frozen", interrupt).off("died", interrupt))
    }
    invalidate() {
        this.next = 0
        this.waypoint = undefined
        this.cell = -1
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
            this.timed = undefined
            u.target = undefined
            if (u.moving) this.stop()
            return
        }
        if (
            group.band === "middle" &&
            now < this.next &&
            this.revision === nav.geo.revision &&
            !u.moveLocked &&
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
        if (u.attacking || u.moveLocked) {
            u.stopMoving()
            if (u.target) {
                u.updateFacingDirection()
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
        if (b.state === "combat") {
            u.updateFacingDirection()
            const retreat = { x: u.x + (u.x - hero.x) * 0.5, y: u.y + (u.y - hero.y) * 0.5 }
            if (
                range <= tile ||
                d >= range * 0.55 ||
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
        u.facing = facingFromAngle(angle)
        u.animator.walk()
    }
}
