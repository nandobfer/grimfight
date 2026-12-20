import type { Creature } from "../../../creature/Creature"
import { facingFromAngle } from "../../../creature/components/CreatureFacing"
import { AdventureCombat } from "../AdventureController"
import type { Point } from "../AdventureTypes"
import { distance } from "../Dungeon/DungeonNavigation"

export const attacks = ["Golpe real", "Decreto do Rei", "Sepultura profana", "Execução real"]
export type Strike = {
    kind: number
    angle: number
    origin: Point
    points: Point[]
    radius: number
    length: number
    duration: number
    remaining: number
}
export function hit(s: Strike, p: Point) {
    const dx = p.x - s.origin.x,
        dy = p.y - s.origin.y
    const forward = dx * Math.cos(s.angle) + dy * Math.sin(s.angle)
    if (s.kind === 3) return forward >= 0 && forward <= s.length && Math.abs(dx * Math.sin(s.angle) - dy * Math.cos(s.angle)) <= s.radius
    if (s.kind === 1) return distance(p, s.origin) <= s.radius && forward >= distance(p, s.origin) * 0.5
    return s.points.some((c) => distance(c, p) <= s.radius)
}
export class AdventureBoss extends AdventureCombat {
    strike?: Strike
    enraged = false
    private cooldown = 500
    private index = 0
    center: Point
    // The host advances the clock once per preupdate, before player commands.
    override decide() {
        if (this.strike || this.unit.frozen) this.unit.stopMoving()
    }
    protected override eligible(t: Creature) {
        return t.active && t.health > 0 && t.canBeTargeted && this.clearLine(this.unit, t)
    }
    tick(delta: number, targets: Creature[]) {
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
            if (s.kind === 3) u.teleportTo(s.points[0].x, s.points[0].y)
            u.idle()
            for (const t of targets) {
                if (!u.active || !this.eligible(t) || !hit(s, t)) continue
                const damage = u.calculateDamage(s.kind === 0 ? u.attackDamage : u.abilityPower)
                t.takeDamage(damage.value, u, "normal", damage.crit, true, attacks[s.kind], s.kind === 0 ? "basic-attack" : undefined)
            }
            return
        }
        if ((this.cooldown -= delta) > 0) return
        const valid = targets.filter((t) => this.eligible(t)).sort((a, b) => distance(a, u) - distance(b, u))
        const t = valid[0]
        if (!t) return
        const angle = Math.atan2(t.y - u.y, t.x - u.x)
        u.facing = facingFromAngle(angle)
        const kind = this.index % 4
        if (kind < 2 && distance(u, t) > (kind ? 142 : 78) && this.cooldown > -1400) {
            u.setVelocity(Math.cos(angle) * u.speed, Math.sin(angle) * u.speed)
            u.animator.walk()
            return
        }
        this.index++
        u.stopMoving()
        const origin = { x: u.x, y: u.y },
            duration = [600, 1100, 1500, 950][kind]
        let length = 0
        const at = (d: number) => ({ x: u.x + d * Math.cos(angle), y: u.y + d * Math.sin(angle) })
        if (kind === 3)
            while (length < 360) {
                const p = at(length + 4)
                if (Math.max(Math.abs(p.x - this.center.x), Math.abs(p.y - this.center.y)) > 218) break
                length += 4
            }
        const points = kind === 3 ? [at(length)] : kind === 2 ? valid.map(({ x, y }) => ({ x, y })) : [origin]
        this.strike = { kind, origin, angle, points, length, radius: [88, 174, 62, 43][kind], duration, remaining: duration }
        const action = kind === 2 ? "casting" : kind === 1 ? "attacking2" : "attacking1"
        const key = u.animator.keyFor(action)
        if (u.getAnimation(key)) u.play({ key, duration, repeat: 0 })
    }
}

export function drawStrike(g: Phaser.GameObjects.Graphics, s: Strike) {
    const { origin: o, radius: r, angle: a } = s
    g.lineStyle(3, 0xffc076).fillStyle(0xff3827, 0.16 + 0.35 * (1 - s.remaining / s.duration))
    if (s.kind === 1)
        g.beginPath()
            .moveTo(o.x, o.y)
            .arc(o.x, o.y, r, a - Math.PI / 3, a + Math.PI / 3)
            .closePath()
            .fillPath()
            .strokePath()
    else if (s.kind === 3) {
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
    if (s.kind === 2 && s.remaining < 320) {
        const rise = 1 - s.remaining / 320
        g.fillStyle(0xffe5bc, rise).lineStyle(2, 0x431833, rise)
        for (const { x, y } of s.points) {
            for (const i of [-1, 0, 1]) {
                const base = x + i * 17, top = y + 10 - rise * (64 - Math.abs(i) * 18)
                g.fillTriangle(base - 7, y + 10, base + 7, y + 10, base + i * 10, top)
                    .strokeTriangle(base - 7, y + 10, base + 7, y + 10, base + i * 10, top)
            }
        }
    }
}
