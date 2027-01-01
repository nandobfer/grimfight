import Phaser from "phaser"
import type { Creature } from "../../Creature"
import { LunarArrow, type LunarKind } from "../../../objects/Projectile/LunarArrow"
import { combatDelta } from "../../../systems/CombatClock"
import { arrowPower, arrows } from "./LunaAspects"
import { showDamageText } from "../../../ui/DamageNumbers"
import { lunarSounds } from "../../../systems/Audio/LunaAudio"
import { sameEncounter } from "./LunaEclipse"

export function salvo(ap: number, ad: number, roll: () => number) {
    const count = arrows(ap)
    return Array.from({ length: count }, (_, i) => {
        const angle = ((i + 0.5) * Math.PI) / count
        return {
            power: arrowPower(ad),
            wait: 100 + (350 * (i + roll())) / count,
            x: 30 * Math.cos(angle),
            y: -18 - 24 * Math.sin(angle),
            bend: (i < count / 2 ? 1 : -1) * (0.42 + Math.abs(Math.cos(angle)) * 0.43),
        }
    })
}
export function steer(x: number, y: number, bend: number) {
    return Math.atan2(y, x) + bend * Math.min(1, Math.hypot(x, y) / 160)
}
export type SavedArrow = {
    kind: LunarKind
    target: string | null
    volley: number
    power: number
    wait: number
    bend: number
    x: number
    y: number
    angle: number
    vx: number
    vy: number
    remaining?: number
}
export class LunaQuiver {
    private shots = new Set<LunarArrow>()
    private serial = 0
    private previous = 0
    constructor(private readonly owner: Creature) {
        const events = owner.scene.events
        const world = owner.scene.usesBoard === false ? owner.scene.physics.world : undefined
        const sweep = () => {
            for (const shot of this.shots) {
                if (shot.wait || !shot.active) continue
                const hit = owner.control?.wallContact(shot.body)
                if (hit) shot.onHitWall(hit)
            }
        }
        world?.on("worldstep", sweep)
        const clear = () => {
            this.previous = 0
            for (const s of this.shots) s.destroy()
        }
        const onDeath = () => {
            this.previous = 0
            for (const shot of this.shots) if (shot.kind === "arcane") shot.destroy()
        }
        events.on("gamestate", clear)
        owner.on("died", onDeath)
        const dispose = () => {
            world?.off("worldstep", sweep)
            clear()
            events.off("gamestate", clear)
            events.off("update", this.step)
            events.off("postupdate", this.trails)
            events.off("shutdown", dispose)
            owner.off("died", onDeath)
            owner.off("destroy", dispose)
        }
        owner.once("destroy", dispose)
        events.once("shutdown", dispose)
    }
    private trails = () => {
        for (const shot of this.shots) shot.syncTrail()
    }
    private track(s: LunarArrow) {
        const events = this.owner.scene.events
        if (!this.shots.size) {
            events.on("update", this.step)
            events.on("postupdate", this.trails)
        }
        this.shots.add(s)
        s.once("destroy", () => {
            this.shots.delete(s)
            if (!this.shots.size) {
                events.off("update", this.step)
                events.off("postupdate", this.trails)
            }
        })
        return s
    }
    launch(target: Creature, hunter: boolean) {
        const u = this.owner,
            id = ++this.serial
        this.track(new LunarArrow(u, target, hunter ? "arrow" : "orb", 0, 0, 0, id)).fire(target)
        if (!hunter) return
        u.scene.audioDirector?.emit(lunarSounds.flight, u, u, false, target)
        const batch = salvo(u.abilityPower, u.attackDamage, () => Phaser.Math.RND.frac())
        if (this.previous && batch.length > this.previous) showDamageText(u.scene, u.x, u.y - 42, `Aljava ×${batch.length}`)
        this.previous = batch.length
        for (const { power, wait, x, y, bend } of batch) {
            const point = { x: u.x + x, y: u.y + y }
            const start = u.control && !u.control.clearLine(u, point) ? u : point
            this.track(new LunarArrow(u, target, "arcane", power, wait, bend, id)).suspend(start.x, start.y)
        }
    }
    private valid(s: { x: number; y: number }, v: Creature) {
        const u = this.owner
        return v.active && v.canBeTargeted && v.health > 0 && sameEncounter(u, v) && (!u.control || u.control.clearLine(s, v))
    }
    private replacement(s: { x: number; y: number }) {
        let next: Creature | undefined
        let nearest = this.owner.calculateAttackRange() ** 2
        for (const v of this.owner.getEnemyTeam().getChildren(true, true)) {
            const d = (s.x - v.x) ** 2 + (s.y - v.y) ** 2
            if (d <= nearest && (!next || d < nearest) && this.valid(s, v)) {
                nearest = d
                next = v
            }
        }
        return next
    }
    private step = (_time: number, delta: number) => {
        const u = this.owner,
            dt = combatDelta(u.scene, delta)
        if (!dt || u.scene.state !== "fighting") return
        for (const s of this.shots) {
            if (!s.active) continue
            if (!this.valid(s, s.victim)) {
                const next = s.kind === "arcane" ? this.replacement(s) : undefined
                if (!next) {
                    s.destroy()
                    continue
                }
                s.victim = next
            }
            const angle = steer(s.victim.x - s.x, s.victim.y - s.y, s.bend)
            s.setRotation(angle)
            if (s.wait) {
                s.wait = s.remainingWait(dt)
                s.setAlpha(1 - (0.6 * s.wait) / 450)
                if (s.wait) continue
                s.body.enable = true
                s.body.reset(s.x, s.y)
                s.fireAtAngle(angle, s.x, s.y, s.victim)
            } else u.scene.physics.velocityFromRotation(angle, s.speed, s.body.velocity)
        }
    }
    snapshot(ids: Map<Creature, string>): SavedArrow[] {
        return [...this.shots].flatMap((s) => {
            // A removed summon can disappear from the floor before the next targeting step.
            const target = ids.get(s.victim) ?? null
            return (target || s.kind === "arcane") && s.active
                ? [
                      {
                          target,
                          kind: s.kind,
                          volley: s.volley,
                          wait: s.wait ? s.remainingWait() : 0,
                          bend: s.bend,
                          power: s.power,
                          x: s.x,
                          y: s.y,
                          angle: s.rotation,
                          vx: s.body.velocity.x,
                          vy: s.body.velocity.y,
                          remaining: s.flightRemaining,
                      },
                  ]
                : []
        })
    }
    restore(rows: SavedArrow[], units: Map<string, Creature>) {
        for (const shot of this.shots) shot.destroy()
        for (const r of rows) {
            let target = r.target === null ? undefined : units.get(r.target)
            if (r.kind === "arcane" && (!target || !this.valid(r, target))) target = this.replacement(r)
            if (!target) continue
            this.serial = Math.max(this.serial, r.volley)
            const s = this.track(new LunarArrow(this.owner, target, r.kind, r.power, r.wait, r.bend, r.volley))
            if (r.wait) {
                s.suspend(r.x, r.y)
            } else {
                s.body.reset(r.x, r.y)
                s.resumeFlight(r.angle, r.x, r.y, r.remaining)
            }
            s.setRotation(r.angle)
            s.setVelocity(r.vx, r.vy)
        }
    }
}
