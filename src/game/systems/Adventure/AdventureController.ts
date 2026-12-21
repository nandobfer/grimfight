import { adjacent } from './Heroes/AdventureRangedGeometry'
import { movementBlocked } from './Heroes/AdventureA09'
import type { Creature } from "../../creature/Creature"
import { AdventureDisplacement, landing } from "./Heroes/AdventureDisplacement"
import { distance } from "./Dungeon/DungeonNavigation"
import { facingFromAngle } from "../../creature/components/CreatureFacing"
import type { AdventureEncounter } from "./AdventureEncounter"
import { clearLine, inside, type Obstacles } from "./AdventureGeometry"
import { wallContact, type FlightBody } from "./AdventureFlight"
import { reachable, score, selectTarget, type Aim } from "./AdventureTargeting"
import { training, type Point, type Pilot, type Rect } from "./AdventureTypes"

export function velocity(x: number, y: number, speed: number, blocked: boolean) {
    const factor = blocked ? 0 : speed * training.speedFactor
    return { x: x * factor, y: y * factor }
}

export abstract class AdventureCombat {
    private action = 0
    pendingTarget?: Creature
    protected cancelPendingAttack() {
        this.action++
        this.pendingTarget = undefined
    }
    constructor(
        protected unit: Creature,
        protected encounter: AdventureEncounter,
        protected walls: Obstacles,
    ) {
        this.motion = new AdventureDisplacement(unit, walls)
    }
    readonly motion: AdventureDisplacement
    destination?: Point
    local(t: Creature) {
        return t.active && t.health > 0 && t.canBeTargeted && distance(this.unit, t) <= training.detection && this.clearLine(this.unit, t)
    }
    protected aimed(t: Creature) {
        return this.local(t)
    }
    abstract decide(): void
    protected abstract eligible(target: Creature): boolean
    clearLine(from: Point, to: Point) {
        return clearLine(from, to, this.walls)
    }
    wallContact(body: FlightBody, victim?: Rect) {
        const { prev: a, position: b, width, height } = body
        const walls =
            "nearby" in this.walls
                ? this.walls.nearby(
                      { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y) },
                      { x: Math.max(a.x, b.x) + width, y: Math.max(a.y, b.y) + height },
                  )
                : this.walls
        return wallContact(body, walls, victim)
    }
    private get ready() {
        const u = this.unit
        return this.encounter.phase === "playing" && u.active && u.health > 0 && !u.frozen && !u.casting
    }
    canCast(): boolean {
        const u = this.unit
        if (!this.ready || u.manaLocked) return false
        if (["mordred", "dracula", "rukia", "fandral", "edno"].includes(u.name)) {
            const candidates = u
                .getEnemyTeam()
                .getChildren(true, true)
                .filter((t) => this.aimed(t))
            const priority = (t: Creature) =>
                u.name === "dracula" ? t.health / t.maxHealth : distance(u, t) * (u.name === "mordred" ? -1 : 1)
            candidates.sort((a, b) => priority(a) - priority(b))
            for (const t of candidates) {
                this.destination = u.name === "edno" || (u.name === "fandral" && this.eligible(t)) ? undefined : landing(u, t, this.walls)
                if (!this.destination && u.name !== "edno" && u.name !== "fandral") continue
                if (!this.destination && u.name === "fandral" && !this.eligible(t)) continue
                u.target = t
                u.updateFacingDirection()
                return true
            }
            return false
        }
        return (
            u.name === "maximus" ||
            (!!u.target &&
                this.eligible(u.target) &&
                (u.name !== "lizwan" || [...u.target.statusEffects].some((e) => "damageType" in e && e.damageType === "poison")))
        )
    }
    beginAttack(target: Creature) {
        this.pendingTarget = target
        const id = ++this.action
        return () => {
            if (id !== this.action) return
            this.pendingTarget = undefined
            ++this.action
            const u = this.unit
            if (!this.ready || !u.attacking || u.attackLocked || !this.eligible(target)) return
            const selected = u.target
            u.target = target
            try {
                u.adventureCombat?.contact(target)
                u.landAttack()
            } finally {
                u.target = selected?.active && selected.health > 0 ? selected : undefined
            }
        }
    }
}

export class AdventureController extends AdventureCombat {
    browsing = false
    override canCast() {
        return !this.browsing && super.canCast()
    }
    private aim?: Aim
    protected override aimed(t: Creature) {
        return !!this.aim && Number.isFinite(score(t, { ...this.aim, range: training.detection }))
    }
    clearInput() {
        this.aim = undefined
        this.cancelPendingAttack()
    }
    prepare(view: Rect, hero: Pilot, personalSight = false) {
        const command = this.browsing ? undefined : this.encounter.command
        this.aim = command && {
            command,
            view,
            origin: this.unit,
            walls: this.walls,
            range: this.unit.calculateAttackRange(),
            halfAngle: (training.halfAngle[hero] * Math.PI) / 180,
            alignment: training.alignment,
            margin: training.margin,
            personalSight,
        }
    }
    protected override eligible(target: Creature) {
        if (this.unit.name === 'freud' && this.aim && adjacent(this.unit, target))
            return inside(target, this.aim.view) && reachable(this.unit, target, this.unit.calculateAttackRange(), this.walls, this.aim.personalSight)
        return !!this.aim && Number.isFinite(score(target, this.aim))
    }
    override decide() {
        const u = this.unit
        if (this.motion.tick()) return
        if (this.browsing || !this.aim || !this.encounter.command || u.health <= 0) {
            u.stopMoving()
            u.target = undefined
            return
        }
        const { aimX, aimY, moveX, moveY } = this.aim.command
        const v = velocity(moveX, moveY, u.speed, movementBlocked(u))
        u.setVelocity(v.x, v.y)
        u.moving = !!(v.x || v.y)
        if (u.moving) u.emit("move", u)
        if(u.casting && u.name==='yue')return
        const enemies=u.getEnemyTeam().getChildren()
        const threat=u.name==='freud'?enemies.find(t=>adjacent(u,t)&&this.eligible(t)):undefined
        u.target = threat ?? selectTarget(enemies, this.aim, u.target)
        if (u.frozen || u.casting) return
        const aiming = aimX || aimY
        if (aiming || u.moving || threat) {
            const facing = facingFromAngle(threat && !u.attacking ? Math.atan2(threat.y-u.y,threat.x-u.x) : aiming ? Math.atan2(aimY, aimX) : Math.atan2(v.y, v.x))
            if (facing !== u.facing) {
                u.facing = facing
                u.faceCurrentDirection()
            }
        }
        if (u.target) u.startAttack()
        if (!u.attacking) {
            if (u.moving) u.animator.walk()
            else u.idle()
        }
    }
}
