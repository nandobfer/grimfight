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

const leash = tile * 5
export class AdventureCompanion extends AdventureCombat {
    private occupancy = new DungeonOccupancy()
    private waypoint?: Point
    private next = 0
    private revision = -1
    private lastGoal?: Creature
    leader?: Creature
    state = "Acompanhando"
    private nearby: Creature[] = []
    constructor(
        unit: Creature,
        encounter: AdventureEncounter,
        private nav: DungeonNavigation,
        private slot: number,
        private sight?: DungeonVisibility,
    ) {
        super(unit, encounter, nav.geo)
    }
    local(t: Creature) {
        return (
            this.unit.active &&
            !!this.leader?.active &&
            distance(this.leader, t) <= leash &&
            reachable(this.unit, t, training.detection, this.walls)
        )
    }
    protected override eligible(t: Creature) {
        return this.local(t) && distance(this.unit, t) <= this.unit.calculateAttackRange()
    }
    override decide() {
        const u = this.unit,
            l = this.leader,
            nav = this.nav,
            now = u.scene.combatClock.nowMs
        if (!l?.active || this.encounter.phase !== "playing" || u.casting || u.frozen || u.health <= 0) {
            if (!u.casting) u.target = undefined
            return u.stopMoving()
        }
        const gap = distance(u, l),
            range = u.calculateAttackRange()
        let enemy: Creature | undefined,
            best = Infinity
        if (gap < leash)
            for (const t of u.scene.combatProximity.queryCircle(u.x, u.y, training.detection, this.nearby)) {
                if (t.team !== u.scene.enemyTeam || !this.local(t)) continue
                const score = distance(u, t) + (t.target === l || t.target === u ? 0 : tile) - (u.target === t ? tile / 2 : 0)
                if (score < best) {
                    best = score
                    enemy = t
                }
            }
        u.target = enemy
        this.state = enemy ? "Protegendo" : gap > leash ? "Retornando" : "Acompanhando"
        if (enemy && this.eligible(enemy)) {
            this.state = "Combatendo"
            u.stopMoving()
            u.updateFacingDirection()
            u.startAttack()
            return
        }
        if (u.moveLocked || u.attacking) return u.stopMoving()
        const e = bodyExtentsOf(u),
            goal = enemy ?? l
        const stop = () => {
            u.stopMoving()
            u.idle()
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
        if (this.occupancy.stalled(u, now)) {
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
        const angle = Math.atan2(aim.y - u.y, aim.x - u.x)
        const speed = training.speedFactor * Math.max(u.speed, l.speed * (gap > tile * 2 ? 1.35 : 1))
        u.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed)
        u.moving = true
        u.emit("move", u)
        u.facing = facingFromAngle(angle)
        u.animator.walk()
    }
}
