import { lanes } from "./SanctuaryAttacks"
import { clipIce } from './IceVisibility'
import { exits } from "./AdventureStrike"
import type { DungeonNavigation } from "../Dungeon/DungeonNavigation"
import { bodyExtentsOf } from "../../Movement/ArenaBounds"
import type { Creature } from "../../../creature/Creature"
import { facingFromAngle } from "../../../creature/components/CreatureFacing"
import { AdventureCombat } from "../AdventureController"
import type { AdventureEncounter } from "../AdventureEncounter"
import type { Obstacles } from "../AdventureGeometry"
import type { Point } from "../AdventureTypes"
import { distance } from "../Dungeon/DungeonNavigation"

import { royalStrikes, type BossAttack } from "./AdventureBalance"
import { halfCone, hit, shapeOf, type Strike } from "./AdventureStrike"
export { hit, type Strike } from "./AdventureStrike"
export class AdventureBoss extends AdventureCombat {
    constructor(
        unit: Creature,
        encounter: AdventureEncounter,
        walls: Obstacles,
        private readonly pattern: readonly [BossAttack, ...BossAttack[]] = royalStrikes,
        private nav?: DungeonNavigation,
        private controlHit?: (user: Creature, target: Creature) => void,
    ) {
        super(unit, encounter, walls)
    }
    strike?: Strike
    enraged = false
    private cooldown = 500
    private index = 0
    snapshot() {
        return { index: this.index, enraged: this.enraged, cooldown: this.cooldown, strike: structuredClone(this.strike) }
    }
    resume(s: ReturnType<AdventureBoss["snapshot"]>) {
        this.index = s.index
        this.enraged = s.enraged
        this.cooldown = s.cooldown
        this.strike = structuredClone(s.strike)
        if (this.strike?.lanes && this.unit.name === 'glacial_guardian') clipIce(this.strike, this.walls)
        if (this.enraged) this.unit.setTint(0x72faff)
    }
    center: Point
    // The host advances the clock once per preupdate, before player commands.
    override decide() {
        if (this.strike || this.unit.frozen) this.unit.stopMoving()
    }
    protected override eligible(t: Creature) {
        return t.active && t.health > 0 && t.canBeTargeted && this.clearLine(this.unit, t)
    }
    tick(delta: number, targets?: Creature[]) {
        const u = this.unit
        if (!u.active || u.frozen || u.health <= 0) {
            this.strike = undefined
            u.stopMoving()
            return
        }
        if (u.health < u.maxHealth / 2 && !this.enraged) {
            this.enraged = true
            u.setTint(0x72faff)
        }
        const s = this.strike
        if (s) {
            if ((s.remaining -= delta) > 0) return
            this.strike = undefined
            this.cooldown = this.enraged ? 700 : 1100
            const attack = this.pattern[s.kind]
            if (attack.shape === "strip" && attack.charge) u.teleportTo(s.points[0].x, s.points[0].y)
            u.idle()
            const limit = attack.limit?.(u.scene.floor) ?? Infinity
            for (const t of new Set(targets ?? u.getEnemyTeam().getChildren(true, true))) {
                if (!u.active || !t.active || t.health <= 0 || t.isInvulnerable || !hit(s, t) || !this.clearLine(s.lanes ? s.origin : u, t)) continue
                const damage = u.calculateDamage(u[attack.attribute] * attack.factor)
                t.takeDamage(
                    Math.min(damage.value, limit),
                    u,
                    "normal",
                    damage.crit,
                    true,
                    attack.name,
                    attack.basic ? "basic-attack" : undefined,
                )
                if (this.nav && attack.shape === "circles") this.controlHit?.(u, t)
            }
            return
        }
        if ((this.cooldown -= delta) > 0) return
        const valid = (targets ?? u.getEnemyTeam().getChildren(true, true))
            .filter((t) => this.eligible(t))
            .sort((a, b) => distance(a, u) - distance(b, u))
        const t = valid[0]
        if (!t) return
        const angle = Math.atan2(t.y - u.y, t.x - u.x)
        u.facing = facingFromAngle(angle)
        const kind = this.index % this.pattern.length
        const attack = this.pattern[kind]
        if (attack.approach !== undefined && distance(u, t) > attack.approach && this.cooldown > -1400) {
            u.setVelocity(Math.cos(angle) * u.speed, Math.sin(angle) * u.speed)
            u.animator.walk()
            return
        }
        this.index++
        u.stopMoving()
        const origin = { x: u.x, y: u.y },
            { duration, radius, shape, name, animation } = attack
        let length = 0
        const at = (d: number) => ({ x: u.x + d * Math.cos(angle), y: u.y + d * Math.sin(angle) })
        if (attack.shape === "strip")
            while (length < attack.length) {
                const next = Math.min(length + 4, attack.length)
                const p = at(next)
                if (Math.max(Math.abs(p.x - this.center.x), Math.abs(p.y - this.center.y)) > attack.arenaLimit) break
                length = next
            }
        const targeted = attack.shape === "circles" && attack.centers === "targets"
        const points = shape === "strip" ? [at(length)] : targeted ? valid.map(({ x, y }) => ({ x, y })) : [origin]
        const spikes = attack.shape === "circles" && attack.spikes
        this.strike = { kind, name, shape, spikes, origin, angle, points, length, radius, duration, remaining: duration }
        if (this.nav) {
            const warning = this.strike
            if (attack.shape === "strip")
                warning.lanes = lanes(warning, this.center, u.name === "glacial_guardian", this.enraged, Math.floor((this.index - 1) / 4))
            const safe = () => {
                if (warning.lanes && u.name === 'glacial_guardian') clipIce(warning, this.walls)
                return valid.every(
                    (v) =>
                        !hit(warning, v) ||
                        exits(warning, v, 8).some(
                            (q) => distance(v, q) < (v.speed * 1.8 * duration) / 1000 && this.nav!.clear(v, q, bodyExtentsOf(v)),
                        ),
                )
            }
            while (!safe()) {
                if (warning.lanes && warning.lanes.length > 1) warning.lanes.pop()
                else if (warning.radius > 20) {
                    warning.radius *= 0.75
                    for (const l of warning.lanes ?? []) l.radius = warning.radius
                } else {
                    this.strike = undefined
                    this.cooldown = 220
                    return
                }
            }
        }
        const key = u.animator.keyFor(animation)
        if (u.getAnimation(key)) u.play({ key, duration, repeat: 0 })
    }
}

export function drawStrike(g: Phaser.GameObjects.Graphics, s: Strike) {
    if (s.lanes) {
        for (const line of s.lanes) drawStrike(g, { ...line, remaining: s.remaining })
        return
    }
    const { origin: o, radius: r, angle: a } = s
    g.lineStyle(3, 0xffc076).fillStyle(0xff3827, 0.16 + 0.35 * (1 - s.remaining / s.duration))
    if (s.regions) {
        for (const poly of s.regions) {
            g.beginPath().moveTo(poly[0].x,poly[0].y)
            for (let i=1;i<poly.length;i++) g.lineTo(poly[i].x,poly[i].y)
            g.closePath().fillPath().strokePath()
        }
    } else if (shapeOf(s) === "cone")
        g.beginPath()
            .moveTo(o.x, o.y)
            .arc(o.x, o.y, r, a - halfCone, a + halfCone)
            .closePath()
            .fillPath()
            .strokePath()
    else if (shapeOf(s) === "strip") {
        const x = r * Math.sin(a),
            y = -r * Math.cos(a),
            p = s.points[0]
        g.beginPath()
            .moveTo(o.x + x, o.y + y)
            .lineTo(p.x + x, p.y + y)
            .lineTo(p.x - x, p.y - y)
            .lineTo(o.x - x, o.y - y)
            .closePath()
            .fillPath()
            .strokePath()
    } else
        for (const p of s.points) {
            g.fillCircle(p.x, p.y, r)
                .strokeCircle(p.x, p.y, r)
                .strokeCircle(p.x, p.y, r * (1 - s.remaining / s.duration))
        }
    if (s.spikes && s.remaining < 320) {
        const rise = 1 - s.remaining / 320
        g.fillStyle(0xffe5bc, rise).lineStyle(2, 0x431833, rise)
        for (const { x, y } of s.points) {
            for (const i of [-1, 0, 1]) {
                const base = x + i * 17,
                    top = y + 10 - rise * (64 - Math.abs(i) * 18)
                g.fillTriangle(base - 7, y + 10, base + 7, y + 10, base + i * 10, top).strokeTriangle(
                    base - 7,
                    y + 10,
                    base + 7,
                    y + 10,
                    base + i * 10,
                    top,
                )
            }
        }
    }
}
