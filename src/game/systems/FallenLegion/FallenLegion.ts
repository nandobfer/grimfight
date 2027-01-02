import type { Creature } from "../../creature/Creature"
import { facingFromAngle } from "../../creature/components/CreatureFacing"
import { Stun } from "../../objects/StatusEffect/Stun"
import { FallenLegionFx } from "../../fx/FallenLegionFx"
import { FallenLegionAudio } from "../Audio/FallenLegionAudio"
import { Battlefield, bounds, touches } from "./FallenLegionCollision"
import { Formation } from "./FallenLegionFormation"
import { charge, initialRanks, legion, shieldGrant, stage, thrust, type LegionSave } from "./FallenLegionRules"

export class FallenLegion {
    private readonly fx: FallenLegionFx
    private readonly audio: FallenLegionAudio
    private readonly hit = new Set<Creature>()
    private serial = 0
    private orderLocked = false
    private showDuringRecovery = false
    private static readonly poseMs = 65
    state?: LegionSave
    constructor(private u: Creature) {
        this.fx = new FallenLegionFx(u)
        this.audio = new FallenLegionAudio(u)
    }
    get active() {
        return !!this.state && this.state.phase !== "fade"
    }
    get commands() {
        return this.state?.phase === "order" || this.state?.phase === "waiting"
    }
    available() {
        const u = this.u
        return (
            !this.active &&
            !u.manaLocked &&
            u.active &&
            u.health > 0 &&
            !u.frozen &&
            !u.casting &&
            u.shield < u.maxHealth &&
            u.scene.state === "fighting"
        )
    }
    cast(atImpact = false) {
        if (!this.available()) return false
        this.clear()
        const u = this.u,
            base = initialRanks(u),
            before = u.shield
        const grant = shieldGrant(u)
        u.manaLocked = true
        u.gainShield(grant, { healer: u, source: u.abilityName })
        const initial = u.shield - before
        if (!(initial > 0)) {
            u.manaLocked = false
            return false
        }
        this.attach({
            id: ++this.serial,
            phase: "guard",
            angle: this.direction(),
            x: u.x,
            y: u.y,
            count: base,
            base,
            initial,
            left: initial,
            age: 0,
            elapsed: 0,
            stab: 0,
            pulse: 0,
            damage: 0,
            hit: [],
        })
        this.showDuringRecovery = atImpact && u.attacking
        this.draw()
        this.audio.play("legionSteel")
        this.audio.play("legionRise")
        return true
    }
    private attach(s: LegionSave) {
        const u = this.u
        this.state = s
        u.manaLocked = true
        u.on("shield-absorbed", this.absorb)
            .on("died", this.clear)
            .on("destroy", this.clear)
            .on("disengaged", this.clear)
            .on("frozen", this.freeze)
        u.scene.events.on("gamestate", this.clear).on("shutdown", this.clear)
    }
    snapshot(ids: Map<Creature, string>) {
        if (this.active) return { ...this.state!, hit: [...this.hit].flatMap((t) => ids.get(t) ?? []) }
    }
    restore(s: LegionSave, units: Map<string, Creature>) {
        this.clear()
        this.serial = Math.max(this.serial, s.id)
        for (const id of s.hit) {
            const t = units.get(id)
            if (t) this.hit.add(t)
        }
        this.attach({ ...s, left: Math.min(s.left, this.u.shield) })
        // A frozen save can already contain the announced charge before its first tick.
        this.orderLocked = s.phase === "order" || (s.phase === "waiting" && (s.damage > 0 || s.elapsed > 0))
        this.draw()
    }
    private direction() {
        const u = this.u,
            t = u.target,
            m = u.control?.legionAim?.()
        if (m && (m.x || m.y)) return Math.atan2(m.y, m.x)
        if (t?.active && t.health > 0 && (t.x !== u.x || t.y !== u.y)) return Math.atan2(t.y - u.y, t.x - u.x)
        return (
            this.state?.angle ??
            (u.facing === "up" ? -Math.PI / 2 : u.facing === "down" ? Math.PI / 2 : u.facing === "left" ? Math.PI : 0)
        )
    }
    private freeze = () => {
        if (this.state?.phase === "order") {
            this.state.phase = "waiting"
            this.audio.stop()
        }
    }
    private absorb = (totalAbsorbed: number, remaining = totalAbsorbed) => {
        const s = this.state
        if (s?.phase !== "guard" || remaining <= 0) return
        s.left = Math.min(this.u.shield, Math.max(0, s.left - remaining))
        const total = s.base + 2 * stage(s.left, s.initial)
        while (total > s.count) {
            s.count += 2
            s.pulse = 180
            this.audio.play("legionRanks")
        }
        if (!s.left) {
            s.phase = "waiting"
            if (!this.u.frozen) this.order(s)
        }
        this.draw()
    }
    private order(s: LegionSave) {
        const u = this.u
        if (u.attacking) u.animator.stop()
        if (!this.orderLocked) {
            s.x = u.x
            s.y = u.y
            s.angle = this.direction()
            s.damage = charge(u)
            this.orderLocked = true
        }
        s.phase = "order"
        s.elapsed = 0
        u.stopMoving()
        this.audio.play("legionOrder")
    }
    private enemies() {
        return this.u
            .getEnemyTeam()
            .getChildren(true, true)
            .filter((t) => t.active && t.health > 0 && t.canBeTargeted && !t.isInvulnerable)
    }
    private form(s: LegionSave) {
        return new Formation(Battlefield.of(this.u), s)
    }
    // Resolve the geometry before onHit: its mana gain can create a different formation.
    prepareStrike() {
        const u = this.u,
            s = this.state
        if (s?.phase !== "guard" || u.frozen || u.attackLocked || !u.target || !u.combat.canLandAttack(u.target)) return
        s.angle = this.direction()
        s.x = u.x
        s.y = u.y
        const form = this.form(s),
            targets = this.enemies(),
            hits = new Map<Creature, number>(),
            ad = u.attackDamage
        for (const p of form.slots) {
            const tip = form.tip(p, legion.reach)
            for (const t of targets)
                if (tip.t > 0 && touches(p, tip, t, legion.radius) && (!u.control || u.control.clearLine(p, t)))
                    hits.set(t, (hits.get(t) ?? 0) + p.weight)
        }
        const victim = u.target
        return () => {
            if (this.state !== s || u.frozen || !u.active) return
            s.stab = 150
            this.audio.play("legionThrust", hits.keys().next().value ?? victim)
            this.fx.draw(form)
            for (const [t, n] of hits)
                if (this.state === s && t.active && t.health > 0)
                    t.takeDamage(thrust(ad, n), u, "normal", false, true, u.abilityName)
        }
    }
    private march(s: LegionSave, from: number) {
        const form = this.form(s),
            u = this.u,
            targets = this.enemies()
        for (const p of form.slots) {
            const a = form.at(p, from),
                b = form.at(p, s.elapsed)
            if (a.t < 1) continue
            for (const t of targets) {
                if (this.state !== s) return
                if (this.hit.has(t) || !t.active || !touches(a, b, t, 12) || (u.control && !u.control.clearLine(a, t))) continue
                this.hit.add(t)
                t.takeDamage(s.damage, u, "normal", false, true, u.abilityName)
                if (this.state !== s || !t.active || t.health <= 0 || t.frozen) continue
                // Atomic displacement: no tween or delayed second hit survives a snapshot.
                const end = form.field.sweep(t, form.forward(t, legion.push), bounds(t))
                if (end.t > 0) t.teleportTo(end.x, end.y)
                if (end.solid && this.state === s && t.active) {
                    this.audio.play("legionCrush", t)
                    t.takeDamage(s.damage * legion.crush, u, "normal", false, true, u.abilityName)
                    if (this.state === s && t.active && t.health > 0) new Stun(t, u, legion.stun).start()
                }
            }
        }
    }
    tick(dt: number) {
        const s = this.state,
            u = this.u
        if (!s) return
        if (!u.active || u.scene.state !== "fighting") return this.clear()
        s.age += dt
        s.stab = Math.max(0, s.stab - dt)
        s.pulse = Math.max(0, s.pulse - dt)
        if (s.phase === "guard") {
            s.x = u.x
            s.y = u.y
            if (!u.frozen) s.angle = this.direction()
        }
        if (s.phase === "waiting" && !u.frozen) this.order(s)
        if (s.phase === "order") {
            const used = Math.min(dt, legion.prepare - s.elapsed)
            s.elapsed += used
            dt -= used
            if (s.elapsed >= legion.prepare) {
                s.phase = "march"
                s.elapsed = 0
                this.audio.play("legionMarch")
                u.idle()
            }
        }
        if (s.phase === "march") {
            const from = s.elapsed
            s.elapsed = Math.min(legion.advance, from + dt)
            dt -= s.elapsed - from
            this.march(s, from)
            if (this.state !== s) return
            if (s.elapsed >= legion.advance) {
                s.phase = "fade"
                s.elapsed = 0
                u.manaLocked = false
                this.audio.play("legionFade")
            }
        }
        if (s.phase === "fade" && (s.elapsed += dt) >= legion.fade) return this.clear()
        this.draw()
    }
    private draw() {
        const s = this.state!,
            u = this.u
        if (!s) return
        const guardPose = Math.min(3, Math.floor(s.age / FallenLegion.poseMs))
        if (!u.attacking || guardPose === 3) this.showDuringRecovery = false
        const posing = s.phase === "order" || (s.phase === "guard" && (!u.moving || s.age < 200))
        if (u.name!=="remulo" && !u.frozen && (!u.attacking || this.showDuringRecovery) && posing) {
            if (!u.attacking) u.facing = facingFromAngle(s.angle)
            const key = u.animator.keyFor("casting"),
                frames = u.animator.get(key)?.frames
            const pose =
                s.phase === "order"
                    ? 4 + Math.min(2, Math.floor((3 * s.elapsed) / legion.prepare))
                    : guardPose
            const frame = frames?.[pose]
            if (frame && u.frame?.name !== frame.textureFrame) {
                // Replace only the visible pose after impact; the attack still owns its recovery clock.
                if (!u.attacking) u.anims.stop()
                u.setFrame(frame.textureFrame)
            }
        }
        this.fx.draw(this.form(s))
    }
    clear = () => {
        const u = this.u,
            s = this.state
        if (!s) return
        this.state = undefined
        this.orderLocked = false
        this.showDuringRecovery = false
        this.hit.clear()
        this.audio.stop()
        this.fx.destroy()
        u.off("shield-absorbed", this.absorb)
            .off("died", this.clear)
            .off("destroy", this.clear)
            .off("disengaged", this.clear)
            .off("frozen", this.freeze)
        u.scene?.events?.off("gamestate", this.clear).off("shutdown", this.clear)
        if (s.phase !== "fade") u.manaLocked = false
        if (s.left) {
            u.shield = Math.max(0, u.shield - s.left)
            u.emit("shield-cancelled", s.initial)
            if (u.active && u.scene) u.hud?.showShield()
        }
    }
}
