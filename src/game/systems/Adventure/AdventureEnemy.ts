import type { Creature } from "../../creature/Creature"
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
import { bind } from "../../objects/StatusEffect/WoodlandBind"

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
    private readonly ability: AdventureSpeciesAbility
    get warning() {
        return this.ability.warning
    }
    set warning(s) {
        this.ability.warning = s
    }
    override canCast() {
        return !AdventureSpeciesAbility.replacesCast(this.actor.name) && super.canCast()
    }
    private special(now: number, seen: boolean, d: number) {
        const blocked = this.behavior.state === "return" || this.group.agents.some((a) => a.actor.active && a.warning)
        return this.ability.step(now, seen, d, this.hero, this.party ?? [this.hero], !this.ability.warning && blocked)
    }
    snapshot(now: number) {
        return {
            ...this.ability.snapshot(now),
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
        this.group.band = s.band
        this.behavior.resume(s.behavior, now)
        this.rest = now + s.rest
        this.patrol = s.patrol
        if (this.actor.target) this.hero = this.actor.target
        this.provoked = s.provoked ? this.actor.target : undefined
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
        if (group.band === "far" || u.health <= 0 || u.casting || u.frozen || this.encounter.phase !== "playing") {
            this.warning = undefined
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
        if (this.special(now, seen, d)) return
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
