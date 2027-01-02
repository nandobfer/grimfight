import { adjacent } from '../Heroes/AdventureRangedGeometry'
import type { Creature } from "../../../creature/Creature"
import { facingFromAngle } from "../../../creature/components/CreatureFacing"
import { bodyExtentsOf } from "../../Movement/ArenaBounds"
import { AdventureCombat } from "../AdventureController"
import type { AdventureEncounter } from "../AdventureEncounter"
import { reachable } from "../AdventureTargeting"
import { training, type Point } from "../AdventureTypes"
import { distance, type DungeonNavigation } from "../Dungeon/DungeonNavigation"
import { DungeonOccupancy } from "../Dungeon/DungeonOccupancy"
import { tile } from "../Dungeon/DungeonGenerator"
import type { DungeonVisibility } from "../Dungeon/DungeonVisibility"
import { clearance, crosses, hit, type Strike } from "../Expedition/AdventureStrike"
import { AdventureCompanionEvasion } from "./AdventureCompanionEvasion"
import { arrival, crossing, crossingOngoing, passedBy, segmentGap, type Crossing } from '../Heroes/AdventureSpecialActions'
import { hasSauloReachedMovementPoint, SAULO_GAS_RADIUS } from "../../../creature/classes/SauloPoisonGas"
import { ranged } from '../Heroes/AdventureA09'
import { approachDistance, settled } from "../AdventureApproach"
import { heroRange } from "../Lobby/AdventureHeroCatalog"
import { DEFAULT_PHYSICS_HZ } from "../../Performance/FramePacing"
import { pendingPhysicsMs, type ArcadeWorldTimingLike } from "../../PhysicsSpeedTransition"

export const leash = tile * 5

/**
 * How close Saulo must go by a victim for it to count as crossed: within its body (a quarter tile when unknown),
 * and never more than half the gas radius, so the clouds he drops a short run apart still cover it.
 */
function touch(victim: Creature) {
    const body = victim.body as { width?: number; height?: number } | null | undefined
    const half = body && Number.isFinite(body.width) && Number.isFinite(body.height) ? Math.max(body.width!, body.height!) / 2 : tile / 4
    return Math.min(half, SAULO_GAS_RADIUS / 2)
}
export class AdventureCompanion extends AdventureCombat {
    private occupancy = new DungeonOccupancy()
    private evasion?: AdventureCompanionEvasion
    private waypoint?: Point
    private next = 0
    private revision = -1
    private lastGoal?: Creature
    /** Target this unit settled on: it holds position while that target stays in attack range. */
    private settledOn?: Creature
    /** The strike in progress ran while closing in: its facing is kept until it ends. */
    private closingStrike = false
    leader?: Creature
    state = "Acompanhando"
    private nearby: Creature[] = []
    crossing?: Crossing
    /** Saulo's last crossed victim: the next crossing prefers another enemy, like in the Tower. */
    private crossed?: Creature
    /** Saulo's position on the previous decision, so passing the endpoint within one frame counts as arrival. */
    private trail?: Point
    /** Saulo's crossing in progress: where it started and where the victim stood then. */
    private run?: { crossing: Crossing; start: Point; anchor: Point }
    constructor(
        unit: Creature,
        encounter: AdventureEncounter,
        private nav: DungeonNavigation,
        private slot: number,
        private sight?: DungeonVisibility,
    ) {
        super(unit, encounter, nav.geo)
    }
    guardClear(guard: Creature, point: Point) {
        return !!this.unit.royalShadow && this.nav.clear(this.unit,point,bodyExtentsOf(guard))
    }
    warn(strike?: Strike) {
        if (strike === this.evasion?.strike) return
        this.evasion = strike && new AdventureCompanionEvasion(strike)
        this.occupancy = new DungeonOccupancy()
        this.waypoint = this.lastGoal = this.settledOn = undefined
        this.crossed = this.trail = this.run = undefined
        this.next = 0
        if (this.state === "Esquivando") this.state = "Acompanhando"
    }
    override canCast() {
        if (this.unit.name === "cassio" && this.evasion) return false
        return this.state !== "Esquivando" && !(this.evasion && hit(this.evasion.strike, this.unit)) && super.canCast()
    }
    private get anchor(){
        const independent=this.unit.master?.name==="silvano"||this.unit.name==="remulo"||!!this.unit.royalShadow
        return independent&&!this.leader?.active?this.unit:this.leader
    }
    // A warning can start after the cast, while the companion is hidden.
    ritesCandidate(t: Creature) { return !this.evasion && this.local(t) }
    override local(t: Creature) {
        const leader=this.anchor
        return (
            this.unit.active &&
            !!leader?.active &&
            distance(leader, t) <= leash &&
            reachable(this.unit, t, training.detection, this.walls)
        )
    }
    protected override eligible(t: Creature) {
        return this.local(t) && distance(this.unit, t) <= this.unit.calculateAttackRange()
    }
    canDiveTo(goal: Creature) {
        if (this.canPull(this.unit, goal)) return true
        const body = bodyExtentsOf(this.unit)
        // A partial path is useful for following, but a dive must reach the actual impact point.
        return this.nav.clear(goal, goal, body) && this.nav.route(this.unit, goal, body).reached
    }
    /** Guide manual flight around a corner without issuing ground movement or attacks. */
    flightWaypoint(goal: Creature): Point | undefined {
        const u = this.unit, nav = this.nav, now = u.scene.combatClock.nowMs
        if (this.canPull(u, goal)) return goal
        if (this.lastGoal !== goal || this.revision !== nav.geo.revision || now >= this.next) {
            this.lastGoal = goal
            this.revision = nav.geo.revision
            this.next = now + 150
            this.waypoint = undefined
            const body = bodyExtentsOf(u)
            for (const point of nav.route(u, goal, body).path) {
                if (!nav.clear(u, point, body)) break
                this.waypoint = point
            }
        }
        return this.waypoint && this.canPull(u, this.waypoint) ? this.waypoint : undefined
    }
    override decide() {
        if(this.motion.tick())return
        const u = this.unit,
            l = this.anchor,
            nav = this.nav,
            now = u.scene.combatClock.nowMs
        if (!u.active || this.encounter.phase !== "playing" || (u.casting&&u.name!=='yue') || u.frozen || u.health <= 0) {
            if (!u.casting) u.target = undefined
            return u.stopMoving()
        }
        const danger = this.evasion?.strike
        const walkingSpeed = u.royalShadow?.walkingSpeed ?? u.speed
        // Apply grief to the chosen pace before the controller applies web slowdown.
        const travel = "travelMultiplier" in u && typeof u.travelMultiplier === "number" ? u.travelMultiplier : 1
        if (this.evasion && danger) {
            if(u.name==='dranho'&&hit(danger,u))u.emit('interrupt-channel')
            const pace = training.speedFactor * walkingSpeed * travel
            const speed = pace * (u.webbed ? .4 : 1)
            const inside = hit(danger, u)
            const body = bodyExtentsOf(u)
            const q = !u.rooted && !u.moveLocked && this.evasion.next(u, speed, nav, body, now)
            if (inside || (q && !crosses(danger, u, q))) {
                this.state = "Esquivando"
                u.target = undefined
                if (u.attacking) u.animator.stop()
                if (!q) return u.stopMoving()
                // Yield to neighbours only with enough time for the remaining direct path.
                if (inside && distance(u, q) > 24 && nav.clear(u, q, body)) {
                    const aim = this.occupancy.steer(u, q)
                    if (aim !== u && distance(u, aim) + distance(aim, q) < speed * (danger.remaining - 34) / 1000 &&
                        distance(aim, q) < distance(u, q) && clearance(danger, aim) > clearance(danger, u) &&
                        nav.clear(u, aim, body) && nav.clear(aim, q, body)) return this.walk(aim, pace)
                }
                return this.walk(q, pace)
            }
        }
        if (!l?.active) {
            if(u.name==='dranho')u.emit('interrupt-channel')
            u.target = undefined
            return u.stopMoving()
        }
        const gap = distance(u, l),
            range = u.calculateAttackRange()
        let enemy: Creature | undefined,
            best = Infinity
        const saulo = u.name === 'saulo'
        const body = bodyExtentsOf(u)
        // Saulo's endpoints stay inside the leash, behind open lines and outside the boss warning.
        const pass = (p: Point) => distance(p, l) < leash && nav.clear(u, p, body) && !(danger && crosses(danger, u, p))
        const foe = (t: Creature) => (t.team === u.scene.enemyTeam || t.team === u.scene.enemyTeam.minions) && this.local(t)
        if (saulo) this.contact(u.target)
        const held = saulo && gap < leash && u.target && u.target.active && u.target.health > 0 && u.target.canBeTargeted &&
            foe(u.target) && crossingOngoing(u, this.crossing, tile, pass, this.trail) ? u.target : undefined
        if (held) {
            enemy = held
            // The victim left the poisoned lane before Saulo reached it: keep it, aim through where it stands now.
            if (this.strayed(held)) this.crossing = undefined
        } else if (gap < leash) {
            // Like in the Tower: after passing through a victim, run at the farthest other enemy, or back through the same one.
            if (saulo && u.target && this.crossing?.passed && hasSauloReachedMovementPoint(u, this.crossing.end, arrival(this.crossing, tile), this.trail)) this.crossed = u.target
            let again: Creature | undefined
            for (const t of u.scene.combatProximity.queryCircle(u.x, u.y, training.detection, this.nearby)) {
                if (!foe(t)) continue
                if (t === u.priorityTarget) { enemy = t; break }
                if (saulo && t === this.crossed) {
                    again = t
                    continue
                }
                const score = saulo?-distance(u,t):distance(u, t) + (t.target === l || t.target === u ? 0 : tile) - (u.target === t ? tile / 2 : 0) - (u.name==='freud'&&adjacent(u,t)?training.detection:0)
                if (score < best) {
                    best = score
                    enemy = t
                }
            }
            enemy ??= again
        }
        if(u.target!==enemy)this.crossing=undefined
        if(!u.casting||!(ranged as string[]).includes(u.name))u.target = enemy
        if(u.name==='dranho'&&(!enemy||!this.eligible(enemy)))u.emit('interrupt-channel')
        if (saulo && !enemy) this.crossed = undefined
        if(saulo&&enemy&&!u.moveLocked){
            this.state='Combatendo'
            this.crossing=crossing(u,enemy,tile,pass,this.crossing,this.trail)
        }
        if (saulo) {
            if (!enemy || !this.crossing) this.run = undefined
            else if (this.run?.crossing !== this.crossing) this.run = { crossing: this.crossing, start: { x: u.x, y: u.y }, anchor: { x: enemy.x, y: enemy.y } }
            this.trail = enemy ? { x: u.x, y: u.y } : undefined
        }
        if (saulo && enemy && !u.moveLocked && this.crossing) {
            // Walls don't stop Saulo: near the endpoint he slows down so that the time Arcade can spend this frame (including the
            // balance left from earlier frames, even at another physics rate) never carries him past it. Always by walking, never
            // by teleport, so webs and boss warnings keep ruling the last step too; `walk` applies the web's slow.
            const end = this.crossing.end, pace = u.speed * training.speedFactor
            const world = u.scene.physics?.world as unknown as ArcadeWorldTimingLike | undefined
            const span = pendingPhysicsMs(world, u.scene.combatClock.frameDeltaMs, 1000 / DEFAULT_PHYSICS_HZ)
            return this.walk(end, span > 0 ? Math.min(pace, (distance(u, end) * 1000) / span / (u.webbed ? .4 : 1)) : pace)
        }
        this.state = enemy ? "Protegendo" : gap > leash ? "Retornando" : "Acompanhando"
        // In range but short of the stop point: strike while closing the remaining gap.
        let closing = false
        if (enemy && this.eligible(enemy)) {
            this.state = "Combatendo"
            const stop = approachDistance(range, heroRange(u.baseAttackRange) === "melee", training.approach)
            // Arrival is recorded only by reaching the stop point; a movement lock just pauses the approach.
            const arrived = settled(distance(u, enemy), range, stop, this.settledOn === enemy)
            const hold = arrived || u.rooted || u.moveLocked
            this.settledOn = arrived ? enemy : undefined
            if (hold || u.casting) u.stopMoving()
            if(u.casting)return
            // A strike that runs while closing keeps the facing it started with until it ends, even after stopping.
            if (!u.attacking) this.closingStrike = false
            if (!(u.attacking && (this.closingStrike || !hold))) u.updateFacingDirection()
            if(u.name==='dranho'){if(hold)u.withTargetUpdate()}
            else if(u.name!=='saulo')u.startAttack()
            if(u.army&&u.casting)return
            if (!hold && u.attacking) this.closingStrike = true
            if (hold) return
            closing = true
        } else this.settledOn = undefined
        if (u.rooted || u.moveLocked || (u.attacking && !closing)) return u.stopMoving()
        const e = bodyExtentsOf(u),
            goal = enemy ?? l
        const stop = () => {
            u.stopMoving()
            if (!u.attacking) u.idle()
        }
        if (now >= this.next || this.revision !== nav.geo.revision || goal !== this.lastGoal) {
            this.revision = nav.geo.revision
            this.next = now + 150
            this.lastGoal = goal
            let dest: Point = goal
            if (!enemy) {
                const angle =
                    { down: Math.PI / 2, up: -Math.PI / 2, right: 0, left: Math.PI }[l.facing] +
                    (range > tile ? Math.PI : 0) +
                    [0, 0.9, -0.9, 1.55, -1.55][this.slot % 5]
                const pos = { x: l.x + Math.cos(angle) * tile, y: l.y + Math.sin(angle) * tile }
                if (nav.clear(l, pos, e)) dest = pos
            }
            this.waypoint = dest
            if (!nav.clear(u, dest, e)) {
                const route = nav.route(u, dest, e)
                this.waypoint = route.path[0]
                for (const p of route.path) {
                    if (!nav.clear(u, p, e)) break
                    this.waypoint = p
                }
            }
        }
        const point = this.waypoint
        if (!point || distance(u, point) < 9 || (!enemy && point === l && gap < 40)) return stop()
        if (!danger && this.occupancy.stalled(u, now)) {
            this.next = 0
            if (!enemy && gap > leash && this.occupancy.failures >= 4) {
                const path = nav.route(u, l, e),
                    p = path.path[path.path.length - 2]
                if (
                    path.reached &&
                    p &&
                    path.path.every((step) => this.sight?.explored[nav.cell(step)]) &&
                    !u.scene.combatProximity.queryCircle(p.x, p.y, 40, this.nearby).length
                ) {
                    u.teleportTo(p.x, p.y)
                    this.occupancy.failures = 0
                    return stop()
                }
            }
        }
        const steer = this.occupancy.steer(u, point)
        if (steer === u) return stop()
        const aim = nav.clear(u, steer, e) ? steer : point
        if (danger && (crosses(danger, u, point) || crosses(danger, u, aim))) return stop()
        const speed = training.speedFactor * (danger ? walkingSpeed : Math.max(walkingSpeed, l.speed * (gap > tile * 2 ? 1.35 : 1)))
        this.walk(aim, speed * travel, closing && u.attacking)
    }
    /** Records on the crossing (saved with it) whether Saulo's last step went by its victim. */
    private contact(victim?: Creature) {
        const u = this.unit, c = this.crossing
        if (!c || !victim) return
        // A crossing restored from a save starts its record here.
        if (this.run?.crossing !== c) this.run = { crossing: c, start: { x: u.x, y: u.y }, anchor: { x: victim.x, y: victim.y } }
        if (!c.passed && this.trail && passedBy(this.trail, u, victim, touch(victim))) c.passed = true
    }
    /** The victim stood on the planned lane but is no longer on what remains of it, and Saulo hasn't gone by it yet. */
    private strayed(victim: Creature) {
        const run = this.run, c = this.crossing, r = touch(victim)
        return !!run && !!c && !c.passed && segmentGap(run.start, c.end, run.anchor) <= r && segmentGap(this.unit, c.end, victim) > r
    }
    /** `keepPose` moves the unit without touching facing or animation, so a strike in progress keeps its frames. */
    private walk(aim: Point, speed: number, keepPose = false) {
        const u = this.unit
        const angle = Math.atan2(aim.y - u.y, aim.x - u.x)
        if(u.webbed)speed*=.4
        u.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed)
        u.moving = true
        u.emit("move", u)
        if (keepPose) return
        u.facing = facingFromAngle(angle)
        u.animator.walk()
    }
}
