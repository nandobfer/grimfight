import { occurrenceId } from "../../Audio/CombatAudio"
import { CombatThreatRegistry } from "../../CombatThreats/CombatThreatRegistry"
import type { Creature } from "../../../creature/Creature"
import { bodyExtentsOf } from "../../Movement/ArenaBounds"
import { entryFraction, type Obstacles } from "../AdventureGeometry"
import { distance } from "../Dungeon/DungeonNavigation"
import type { Point } from "../AdventureTypes"

export function clearPath(u: Creature, p: Point, walls: Obstacles) {
    const e = bodyExtentsOf(u)
    const bounds = u.scene.arenaBounds
    if (
        bounds &&
        (p.x - e.left < bounds.left || p.x + e.right > bounds.right || p.y - e.top < bounds.top || p.y + e.bottom > bounds.bottom)
    )
        return false
    const from = { x: u.x - e.left + 0.001, y: u.y - e.top + 0.001 },
        to = { x: p.x - e.left + 0.001, y: p.y - e.top + 0.001 }
    const nearby =
        "nearby" in walls
            ? walls.nearby(
                  { x: Math.min(from.x, to.x), y: Math.min(from.y, to.y) },
                  { x: Math.max(u.x, p.x) + e.right, y: Math.max(u.y, p.y) + e.bottom },
              )
            : walls
    return !nearby.some((w) => entryFraction(from, to, w, e.left + e.right - 0.002, e.top + e.bottom - 0.002) !== Infinity)
}
export function landing(u: Creature, t: Creature, walls: Obstacles, abilityOwner=u.name) {
    const angle =
        abilityOwner === "mordred" ? { up: Math.PI / 2, down: -Math.PI / 2, left: 0, right: Math.PI }[t.facing] : Math.atan2(u.y - t.y, u.x - t.x)
    for (const offset of [0, 1, -1, 2, -2, 3, -3, 4]) {
        const a = angle + (offset * Math.PI) / 4
        const p = { x: t.x + Math.cos(a) * 42, y: t.y + Math.sin(a) * 42 }
        if (!clearPath(u, p, walls)) continue
        if (!u.control?.clearLine(p, t)) continue
        if (u.scene.combatProximity.queryCircle(p.x, p.y, 40, []).some((v) => v !== u && v.active)) continue
        return p
    }
}

export type Step = { target: Creature; end: Point; remaining: number; count: number; original: Creature }
export class AdventureDisplacement {
    private stopSound?:import("../../Audio/PhysicalHeroAudio").MotionSound
    step?: Step
    private leap?: "pending" | number
    private releaseStrike?: () => void
    constructor(
        private u: Creature,
        private walls: Obstacles,
        private readonly bodyOwner: Creature = u,
    ) {}
    start(target: Creature, end: Point, count = 1, original = target, catLeap = false, restored = false) {
        const u = this.u
        if(typeof this.leap==="number")u.scene?.audioDirector?.cancelCue?.(this.leap)
        this.leap=catLeap?"pending":undefined
        this.stopSound?.()
        const audio=u.scene.audioDirector
        if(u.name==="rukia"){
            if(!restored && !this.step && count)audio?.emit("frostChain",u,u,false,target)
            this.stopSound=audio?.physical?.follow(count?"frostRush":"frostReturn",u,u,count?target:undefined)
        }else if(u.name==="chichi" && u.master)this.stopSound=audio?.physical?.follow("kiDash",u,u,target)
        if (!this.step) {
            u.once("frozen", this.stop).once("died", this.stop).once("destroy", this.stop)
            u.animator.stop()
            u.stopMoving()
            u.casting = true
            if (u.name === "rukia") u.manaLocked = true
            u.scene.events.once("shutdown", this.stop).once("gamestate", this.stop)
        }
        const speed = u.name === "rukia" ? 1800 : 1500
        this.step = {
            target,
            end,
            count,
            original,
            remaining: Math.max(90, Math.min((distance(u, end) * 1000) / speed, u.name === "rukia" ? 180 : 220)),
        }
        // Restored Shadow Strikes enter through start() as well. Capture may stop the step synchronously.
        if(u.name==="skeleton_assassin"){
            this.releaseStrike?.()
            const release=CombatThreatRegistry.of(u.scene).track(u,u,this.stop)
            if(this.step)this.releaseStrike=release
        }
    }
    stop = () => {
        if (!this.step) return
        this.releaseStrike?.()
        this.releaseStrike=undefined
        this.stopSound?.()
        this.stopSound=undefined
        if(typeof this.leap==="number")this.u.scene?.audioDirector?.cancelCue?.(this.leap)
        this.leap=undefined
        if(this.u.name==="dracula")this.u.scene?.audioDirector?.cancelCue?.(occurrenceId(this.step))
        this.step = undefined
        this.u.casting = false
        if (this.u.name === "rukia") this.u.manaLocked = false
        this.u.scene?.events.off("shutdown", this.stop).off("gamestate", this.stop)
        this.u.off("frozen", this.stop).off("died", this.stop).off("destroy", this.stop)
    }
    tick() {
        const u = this.u,
            s = this.step
        if (!s) return false
        if(u.rooted){this.stop();return false}
        const { target, end, count, original } = s
        const motion=this.stopSound
        const dt = u.scene.combatClock.frameDeltaMs,
            k = Math.min(1, dt / s.remaining)
        const p = { x: u.x + (end.x - u.x) * k, y: u.y + (end.y - u.y) * k }
        if (!target.active || !clearPath(u, end, this.walls) || !u.control?.clearLine(u, target)) {
            this.stop()
            return true
        }
        if (k === 1 && u.scene.combatProximity.queryCircle(p.x, p.y, 32, []).some((v) => v !== this.bodyOwner && v.active)) {
            this.stop()
            return true
        }
        const moved=p.x!==u.x || p.y!==u.y
        u.teleportTo(p.x, p.y)
        if(moved && this.leap==="pending"){
            this.leap=occurrenceId(s)
            u.scene.audioDirector?.emit("catLeap",u,u,false,target,this.leap)
        }
        s.remaining -= dt
        if (k < 1) return true
        // A completed leap may have started in this very frame. Let its short sound finish.
        if(typeof this.leap==="number"){
            u.scene.events.emit("adventure-audio-stop",this.leap,true)
            this.leap=undefined
        }
        if (!count || !target.canBeTargeted || distance(u, target) > u.calculateAttackRange() || !u.control.local?.(target)) {
            this.stop()
            return true
        }
        // Frozen Blades owns one mana lock across all impacts and the return trip.
        if (u.name !== "rukia") this.stop()
        u.target = target
        u.updateFacingDirection()
        u.faceCurrentDirection()
        if ("arrive" in u && typeof u.arrive === "function") u.arrive(target,motion)
        if (this.step === s && u.active && !u.frozen && u.scene.state === "fighting") {
            const options =
                count > 1
                    ? u
                          .getEnemyTeam()
                          .getChildren(true, true)
                          .filter((t) => u.control?.local?.(t))
                    : []
            const next = options.length ? Phaser.Math.RND.pick(options) : original
            const pos = u.control.local?.(next) && landing(this.bodyOwner, next, this.walls,u.name)
            if (pos) this.start(next, pos, options.length ? count - 1 : 0, original)
        }
        if (this.step === s) this.stop()
        return true
    }
}
