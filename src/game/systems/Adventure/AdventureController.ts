import type { Creature } from "../../creature/Creature"
import { facingFromAngle } from "../../creature/components/CreatureFacing"
import type { AdventureEncounter } from "./AdventureEncounter"
import { clearLine, type Obstacles } from "./AdventureGeometry"
import { wallContact, type FlightBody } from "./AdventureFlight"
import { score, selectTarget, type Aim } from "./AdventureTargeting"
import { training, type Point, type Pilot, type Rect } from "./AdventureTypes"

export function velocity(x: number, y: number, speed: number, blocked: boolean) {
    const factor = blocked ? 0 : speed * training.speedFactor
    return { x: x * factor, y: y * factor }
}

export abstract class AdventureCombat {
    private action = 0
    pendingTarget?:Creature
    protected cancelPendingAttack() { this.action++;this.pendingTarget=undefined }
    constructor(
        protected unit: Creature,
        protected encounter: AdventureEncounter,
        protected walls: Obstacles,
    ) {}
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
        return this.ready && !u.manaLocked && (u.name === "maximus" || (!!u.target && this.eligible(u.target)))
    }
    beginAttack(target: Creature) {
        this.pendingTarget=target
        const id = ++this.action
        return () => {
            if (id !== this.action) return
            this.pendingTarget=undefined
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
        return !!this.aim && Number.isFinite(score(target, this.aim))
    }
    override decide() {
        const u = this.unit
        if (this.browsing || !this.aim || !this.encounter.command || u.health <= 0) {
            u.stopMoving()
            u.target = undefined
            return
        }
        const { aimX, aimY, moveX, moveY } = this.aim.command
        const v = velocity(moveX, moveY, u.speed, u.frozen || u.moveLocked || u.casting)
        u.setVelocity(v.x, v.y)
        u.moving = !!(v.x || v.y)
        if (u.moving) u.emit("move", u)
        u.target = selectTarget(u.getEnemyTeam().getChildren(), this.aim, u.target)
        if (u.frozen || u.casting) return
        const aiming = aimX || aimY
        if (aiming || u.moving) {
            const facing = facingFromAngle(aiming ? Math.atan2(aimY, aimX) : Math.atan2(v.y, v.x))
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
