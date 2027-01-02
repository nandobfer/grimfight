import { adjacent } from './Heroes/AdventureRangedGeometry'
import { movementBlocked } from './Heroes/AdventureA09'
import type { Creature } from "../../creature/Creature"
import { AdventureDisplacement, landing, clearPath } from "./Heroes/AdventureDisplacement"
import { distance } from "./Dungeon/DungeonNavigation"
import { facingFromAngle } from "../../creature/components/CreatureFacing"
import type { AdventureEncounter } from "./AdventureEncounter"
import { clearLine, inside, type Obstacles } from "./AdventureGeometry"
import { wallContact, type FlightBody } from "./AdventureFlight"
import { autoReachable, nearestTarget, reachable, score, selectTarget, type Aim } from "./AdventureTargeting"
import { training, type Point, type Pilot, type Rect } from "./AdventureTypes"

export function velocity(x: number, y: number, speed: number, blocked: boolean) {
    const factor = blocked ? 0 : speed * training.speedFactor
    return { x: x * factor, y: y * factor }
}

export abstract class AdventureCombat {
    private action = 0
    pendingTarget?: Creature
    ritesPath(point: Point) { return clearPath(this.unit, point, this.walls) }
    cancelPendingAttack() {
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
    get obstacles(){return this.walls}
    readonly motion: AdventureDisplacement
    get encounterId() { return this.encounter.id }
    approach(unit:Creature,target:Creature){
        const p=landing(unit,target,this.walls)
        if(p)unit.control?.motion?.start(target,p,0,target,unit.name==="helyna")
    }
    canPull(unit:Creature,p:Point){return clearPath(unit,p,this.walls)}
    offensive(t:Creature){return this.aimed(t)}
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
    protected get ready() {
        const u = this.unit
        return this.encounter.phase === "playing" && u.active && u.health > 0 && !u.frozen && !u.casting
    }
    canCast(): boolean {
        const u = this.unit
        if (u.rooted && ["mordred","dracula","rukia","fandral"].includes(u.name))return false
        if (!this.ready || u.manaLocked) return false
        if(u.name==='remulo')return u.canStartAbility()
        if(u.name==='silvano')return u.getEnemyTeam().getChildren(true,true).some(t=>this.local(t))
        if(u.name==='serginho')return u.canStartAbility()
        if(u.name==='uriel')return u.canStartAbility()
        if (u.name === "luna" || u.name === "bolor") return u.canStartAbility()
        if (u.name === "cassio") return !u.rooted && !u.moveLocked && !this.motion.step
        if(u.name==='dranho')return false
        if(u.name==='helyna'&&u.stance!=='back')return u.resourceType==='mana'&&u.getEnemyTeam().getChildren(true,true).some(t=>this.local(t))
        if(u.name==='melo'||(u.name==='helyna'&&u.stance==='back'))
            return u.team.getChildren(true,true).some(a=>a.health<a.maxHealth&&(a===u||this.local(a)))
        if(u.name==='neryssa'||u.name==='jacrost'||u.name==='melisandre'||u.name==='saulo')
            return u.getEnemyTeam().getChildren(true,true).some(t=>this.local(t))
        if(u.name==='silvia')return u.getEnemyTeam().getChildren(true,true).some(t=>this.aimed(t)||
            (this.local(t)&&t.target&&t.target!==u&&this.local(t.target)))
        if(u.name==='zairon'||u.name==='chichi'){
            if(!u.target||!this.eligible(u.target))return false
            this.destination=landing(u,u,this.walls)
            return !!this.destination
        }
        if (["mordred", "dracula", "rukia", "fandral", "edno", "skeleton_assassin"].includes(u.name)) {
            const candidates = u
                .getEnemyTeam()
                .getChildren(true, true)
                .filter((t) => this.aimed(t))
            const priority = (t: Creature) =>
                u.name === "dracula" ? t.health / t.maxHealth : distance(u, t) * (u.name === "mordred" || u.name==='skeleton_assassin' ? -1 : 1)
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
    validFollowUp(target: Creature) { return this.ready && this.eligible(target) }
    beginAttack(target: Creature) {
        if (this.unit.name === "silvano" || this.unit.master?.name === "silvano" || this.unit.royalShadow || this.unit.army) this.unit.adventureCombat?.contact(target)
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
    legionAim(){
        const c=this.aim?.command
        if(c&&(c.aimX||c.aimY))return {x:c.aimX,y:c.aimY}
    }
    protected override aimed(t: Creature) {
        return (!!this.aim && Number.isFinite(score(t, { ...this.aim, range: training.detection }))) || this.automatic(t)
    }
    /** Every hero attacks on their own unless a touch aim points elsewhere; Saulo, who fights with his trail, only takes aimed targets. */
    private get autonomous() {
        const c = this.aim?.command
        return !!c && this.unit.name !== "saulo" && ((!c.aimX && !c.aimY) || c.aimSource === "mouse")
    }
    /** Automatic choices never reach past the basic attack range, even for longer abilities, and yield to an enemy the aim already picked. */
    private automatic(t: Creature) {
        if (!this.aim || !this.autonomous || !autoReachable(t, this.aim)) return false
        const team = this.unit.getEnemyTeam()
        const manual = selectTarget(team.getChildren(), this.aim, undefined, team.minions?.getChildren())
        return !manual || manual === t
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
            halfAngle: ((hero==="luna"&&this.unit.stance!=="front"?20:training.halfAngle[hero]) * Math.PI) / 180,
            alignment: training.alignment,
            margin: training.margin,
            personalSight,
        }
    }
    protected override eligible(target: Creature) {
        if (this.unit.name === 'freud' && this.aim && adjacent(this.unit, target))
            return inside(target, this.aim.view) && reachable(this.unit, target, this.unit.calculateAttackRange(), this.walls, this.aim.personalSight)
        return (!!this.aim && Number.isFinite(score(target, this.aim))) || this.automatic(target)
    }
    override decide() {
        const u = this.unit
        if (this.motion.tick()) return
        if (this.browsing || !this.aim || !this.encounter.command || u.health <= 0) {
            if(u.name==='dranho')u.emit('interrupt-channel')
            u.stopMoving()
            u.target = undefined
            return
        }
        const { aimX, aimY, moveX, moveY } = this.aim.command
        if(u.name==='dranho'&&(moveX||moveY))u.emit('interrupt-channel')
        const v = velocity(moveX, moveY, u.speed*(u.webbed?.4:1), u.rooted || movementBlocked(u))
        u.setVelocity(v.x, v.y)
        u.moving = !!(v.x || v.y)
        if (u.moving) u.emit("move", u)
        if(u.casting && (u.name==='yue' || u.name==='cassio'))return
        const team = u.getEnemyTeam()
        const enemies = team.getChildren(), minions = team.minions?.getChildren()
        let threat: Creature | undefined
        if (u.name === 'freud') {
            const nearby = (t: Creature) => adjacent(u, t) && this.eligible(t)
            threat = enemies.find(nearby) ?? minions?.find(nearby)
        }
        const manual = threat ? undefined : selectTarget(enemies, this.aim, u.target, minions)
        const preferred = u.priorityTarget
        const auto = threat || manual || !this.autonomous ? undefined :
            preferred && autoReachable(preferred, this.aim) ? preferred : nearestTarget(enemies, this.aim, u.target, minions)
        u.target = threat ?? manual ?? auto
        if (u.frozen || u.casting) return
        const aiming = aimX || aimY
        const facingTarget = auto ?? (threat && !u.attacking ? threat : undefined)
        if (aiming || u.moving || threat || auto) {
            const facing = facingFromAngle(facingTarget ? Math.atan2(facingTarget.y-u.y,facingTarget.x-u.x) : aiming ? Math.atan2(aimY, aimX) : Math.atan2(v.y, v.x))
            if (facing !== u.facing) {
                u.facing = facing
                u.faceCurrentDirection()
            }
        }
        if(u.name==='dranho'){
            if(u.target&&!u.moving){u.withTargetUpdate();return}
            u.emit('interrupt-channel')
        }else if (u.target&&u.name!=='saulo') u.startAttack()
        if (!u.attacking) {
            if (u.moving) u.animator.walk()
            else u.idle()
        }
    }
}
