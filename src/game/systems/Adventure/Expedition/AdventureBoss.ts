import { lanes } from "./SanctuaryAttacks"
import { clipIce } from './IceVisibility'
import { exits } from "./AdventureStrike"
import type { DungeonNavigation } from "../Dungeon/DungeonNavigation"
import { bodyExtentsOf } from "../../Movement/ArenaBounds"
import type { Creature } from "../../../creature/Creature"
import { facingFromAngle } from "../../../creature/components/CreatureFacing"
import { AdventureCombat, AdventureController } from "../AdventureController"
import { RecountLedger } from '../../../tools/RecountLedger'
import type { AdventureEncounter } from "../AdventureEncounter"
import type { Obstacles } from "../AdventureGeometry"
import { training, type Point } from "../AdventureTypes"
import { distance } from "../Dungeon/DungeonNavigation"
import { AdventureSpeciesAbility } from "../AdventureSpeciesAbility"

import { bossBalance, royalStrikes, type BindKind, type BossAttack } from "./AdventureBalance"
import { halfCone, hit, shapeOf, type Strike } from "./AdventureStrike"
export { hit, type Strike } from "./AdventureStrike"

export type BossPattern = readonly [BossAttack, ...BossAttack[]]
const attackAnimations = ["attacking1", "attacking2", "casting"] as const

/**
 * The procedural rotation of one boss encounter. Exactly one creature of the encounter (the
 * carrier) prepares and lands its strikes; a Slime half inherits it when the carrier dies.
 */
export class BossRotation {
    strike?: Strike
    index = 0
    cooldown = 500
    enraged = false
    /** Damage dealt before the floor was restored; the ledger only holds the current session. */
    carried = 0
    readonly bossDamage = new RecountLedger()
    onImpact?: (strike: Strike, sequence: number) => void
    /** Health of the whole lineage. The rotation enrages on the shared pool, not per half. */
    vitality?: () => { health: number; max: number }
    onEnrage?: () => void
    constructor(
        public carrier: Creature,
        readonly pattern: BossPattern,
    ) {}
    get damage() {
        return this.carried + this.bossDamage.snapshot().damage.reduce((sum, d) => sum + d.total, 0)
    }
    snapshot() {
        return { index: this.index, enraged: this.enraged, cooldown: this.cooldown, strike: structuredClone(this.strike), damage: this.damage }
    }
    resume(s: ReturnType<BossRotation["snapshot"]> | Omit<ReturnType<BossRotation["snapshot"]>, "damage">, walls: Obstacles) {
        this.index = s.index
        this.enraged = s.enraged
        this.cooldown = s.cooldown
        this.strike = structuredClone(s.strike)
        this.carried = "damage" in s && Number.isFinite(s.damage) ? s.damage : 0
        if (this.strike) {
            // Saves written before strikes carried their shape name the pattern slot only.
            const attack = this.pattern[this.strike.kind]
            this.strike.shape ??= attack.shape
            this.strike.name ??= attack.name
            clipIce(this.strike, walls)
        }
    }
}

export type BossOptions = {
    rotation?: BossRotation
    /** The species keeps its own ability next to the rotation (D3); original bosses do not. */
    native?: boolean
    /** A summon of the boss: not part of the boss lineage, it keeps every native cast. */
    summoned?: boolean
}

export class AdventureBoss extends AdventureCombat {
    readonly rotation: BossRotation
    private readonly native: boolean
    private readonly summoned: boolean
    private readonly species?: AdventureSpeciesAbility
    constructor(
        unit: Creature,
        encounter: AdventureEncounter,
        walls: Obstacles,
        pattern: BossPattern = royalStrikes,
        private nav?: DungeonNavigation,
        private controlHit?: (user: Creature, target: Creature, kind: BindKind) => void,
        options: BossOptions = {},
    ) {
        super(unit, encounter, walls)
        this.rotation = options.rotation ?? new BossRotation(unit, pattern)
        this.native = !!options.native
        this.summoned = !!options.summoned
        if (this.native && nav && AdventureSpeciesAbility.supports(unit.name))
            this.species = new AdventureSpeciesAbility(unit, nav, (a, b) => this.clearLine(a, b), controlHit)
    }
    get pattern() { return this.rotation.pattern }
    get carrier() { return this.rotation.carrier === this.unit }
    get strike() { return this.rotation.strike }
    set strike(s: Strike | undefined) { this.rotation.strike = s }
    get bossDamage() { return this.rotation.bossDamage }
    set onImpact(f: BossRotation["onImpact"]) { this.rotation.onImpact = f }
    get onImpact() { return this.rotation.onImpact }
    get sequence() { return this.rotation.index }
    get enraged() { return this.rotation.enraged }
    set enraged(v: boolean) { this.rotation.enraged = v }
    // The species warning (Bote, Teia, Ruptura, Nevasca) is drawn and replicated like a common enemy's.
    private shown?: Strike
    get warning() { return this.species ? this.species.warning : this.shown }
    set warning(s: Strike | undefined) {
        if (this.species) this.species.warning = s
        else this.shown = s
    }
    private waypoint?: Point
    private reroute = 0
    snapshot() {
        return { ...this.rotation.snapshot(), ...(this.species ? { species: this.species.snapshot(this.unit.scene.combatClock.nowMs) } : {}) }
    }
    resume(s: ReturnType<AdventureBoss["snapshot"]> | Omit<ReturnType<AdventureBoss["snapshot"]>, "damage">) {
        this.rotation.resume(s, this.walls)
        if (this.species && "species" in s && s.species) this.species.resume(s.species, this.unit.scene.combatClock.nowMs)
        if (this.rotation.enraged) this.unit.setTint(0x72faff)
    }
    /** The species ability alone (warning and cooldown): a summon has no rotation of its own to save. */
    speciesState() {
        return this.species?.snapshot(this.unit.scene.combatClock.nowMs)
    }
    resumeSpecies(s: { warning?: Strike; cooldown?: number }) {
        this.species?.resume(s, this.unit.scene.combatClock.nowMs)
    }
    /** Shows the resumed species warning again once the actor's visual state is applied. */
    replaySpecies() {
        this.species?.replay()
    }
    /** Ends what this creature prepared: the next carrier never lands a strike from a dead origin. */
    release() {
        if (this.carrier) this.rotation.strike = undefined
        this.species?.cancel()
        this.cancelPendingAttack()
    }
    center: Point
    // The host advances the clock once per preupdate, before player commands.
    override canCast() {
        if (!this.native) return false
        // Only the boss lineage is held to unharmful casts; its summons keep their own ability.
        if (!this.summoned && !AdventureSpeciesAbility.bossCast(this.unit.name)) return false
        if ((this.carrier && this.rotation.strike) || this.species?.warning) return false
        return super.canCast()
    }
    private targets() {
        return this.unit.getEnemyTeam().getChildren(true, true)
    }
    override decide() {
        const u = this.unit
        const preparing = this.carrier && !!this.rotation.strike
        if (u.attacking || preparing || u.frozen || u.casting || !u.active || u.health <= 0 || this.encounter.phase !== 'playing') return u.stopMoving()
        if (!u.target || !this.valid(u.target)) {
            u.target = undefined
            for (const t of this.targets()) {
                if (this.valid(t) && (!u.target || distance(u,t) < distance(u,u.target))) u.target = t
            }
            this.waypoint = undefined
        }
        const t = u.target
        if (!t) return u.stopMoving()
        if (this.species) {
            const now = u.scene.combatClock.nowMs
            const seen = this.clearLine(u, t) && distance(u, t) <= training.detection
            if (this.species.step(now, seen, distance(u, t), t, this.targets(), this.carrier && this.rotation.cooldown <= 0)) return
        }
        const next = this.pattern[this.rotation.index % this.pattern.length]
        const approaching = this.carrier && this.rotation.cooldown <= 0 && next.approach && distance(u,t) > next.approach
        if (this.eligible(t) && !approaching) {
            u.stopMoving()
            u.updateFacingDirection()
            if (!this.carrier || this.rotation.cooldown > 0) u.startAttack()
            return
        }
        if (u.rooted || u.moveLocked) return u.stopMoving()
        const extents = bodyExtentsOf(u)
        let goal: Point = t
        if (this.nav && !this.nav.clear(u,t,extents)) {
            if (this.reroute <= 0 || (this.waypoint && distance(u,this.waypoint)<5)) {
                this.waypoint = this.nav.route(u,t,extents).path[0]
                this.reroute = 180
            }
            if (!this.waypoint) return u.stopMoving()
            goal = this.waypoint
        }
        const a = Math.atan2(goal.y-u.y,goal.x-u.x)
        u.facing = facingFromAngle(a)
        u.setVelocity(Math.cos(a)*u.speed, Math.sin(a)*u.speed)
        u.animator.walk()
    }
    private valid(t: Creature) {
        return (!this.unit.team || t.team !== this.unit.team) && t.active && t.health > 0 && t.canBeTargeted && !t.isInvulnerable
    }
    protected override eligible(t: Creature) {
        return this.valid(t) && distance(this.unit,t) <= this.unit.calculateAttackRange() * bossBalance.size && this.clearLine(this.unit, t)
    }
    /** Plays the strike's clip, or the first attack clip the species has, without moving the impact. */
    private animate(animation: BossAttack["animation"], duration: number) {
        const u = this.unit
        for (const action of [animation, ...attackAnimations]) {
            const key = u.animator.keyFor(action)
            if (!u.getAnimation(key)) continue
            u.play({ key, duration, repeat: 0 })
            return
        }
    }
    tick(delta: number, targets?: Creature[]) {
        const u = this.unit
        if (!u.active || u.frozen || u.health <= 0) {
            this.cancelPendingAttack()
            if (this.carrier) this.rotation.strike = undefined
            u.stopMoving()
            return
        }
        if (!this.carrier) return
        const rotation = this.rotation
        this.reroute -= delta
        const pool = rotation.vitality?.() ?? { health: u.health, max: u.maxHealth }
        if (pool.health < pool.max * bossBalance.enrage && !rotation.enraged) {
            rotation.enraged = true
            u.setTint(0x72faff)
            rotation.onEnrage?.()
        }
        const s = rotation.strike
        if (s) {
            if ((s.remaining -= delta) > 0) return
            rotation.strike = undefined
            rotation.cooldown = rotation.enraged ? bossBalance.furiousInterval : bossBalance.interval
            const attack = this.pattern[s.kind]
            if (attack.shape === "strip" && attack.charge && !u.rooted && (!this.nav || this.nav.clear(u,s.points[0],bodyExtentsOf(u)))) u.teleportTo(s.points[0].x, s.points[0].y)
            s.remaining = 0
            rotation.onImpact?.(s,rotation.index)
            // Original bosses have no ability to fill; a species keeps its mana for its own cast.
            if (!this.native && u.maxMana > 0 && u.mana >= u.maxMana) u.gainMana(-u.maxMana)
            u.idle()
            const limit = attack.limit?.(u.scene.floor) ?? Infinity
            for (const t of new Set(targets ?? this.targets())) {
                if (!u.active || u.health <= 0 || !this.valid(t) || !hit(s, t)) continue
                const damage = u.calculateDamage(u[attack.attribute] * attack.factor * (rotation.enraged ? bossBalance.fury : 1))
                t.takeDamage(
                    Math.min(damage.value, limit),
                    u,
                    "normal",
                    damage.crit,
                    true,
                    attack.name,
                    attack.basic ? "basic-attack" : undefined,
                )
                if (attack.shape === "circles" && attack.control && this.valid(t)) this.controlHit?.(u, t, attack.control)
            }
            return
        }
        if ((rotation.cooldown -= delta) > 0 || u.attacking || u.casting || this.species?.warning) return
        const valid = (targets ?? this.targets())
            .filter((t) => this.valid(t) && this.clearLine(u,t))
            .sort((a, b) => distance(a, u) - distance(b, u))
        const t = valid[0]
        if (!t) return
        const angle = Math.atan2(t.y - u.y, t.x - u.x)
        u.facing = facingFromAngle(angle)
        const kind = rotation.index % this.pattern.length
        const attack = this.pattern[kind]
        if (attack.approach !== undefined && distance(u, t) > attack.approach && rotation.cooldown > -1400) return
        rotation.index++
        u.stopMoving()
        const origin = { x: u.x, y: u.y },
            { duration, radius, shape, name, animation } = attack
        let length = 0
        const at = (d: number) => ({ x: u.x + d * Math.cos(angle), y: u.y + d * Math.sin(angle) })
        if (attack.shape === "strip")
            while (length < attack.length) {
                const next = Math.min(length + 4, attack.length)
                const p = at(next)
                // Pursuit can start outside the inner square. Permit travel back into it.
                if (Math.abs(p.x - this.center.x) > Math.max(attack.arenaLimit, Math.abs(origin.x - this.center.x)) ||
                    Math.abs(p.y - this.center.y) > Math.max(attack.arenaLimit, Math.abs(origin.y - this.center.y))) break
                if (attack.charge && this.nav && !this.nav.clear(u,p,bodyExtentsOf(u))) break
                length = next
            }
        if (attack.shape === 'strip' && !attack.layout && !length) {
            rotation.cooldown = 0
            return // The sequence has advanced; try the next pattern on the next tick.
        }
        const targeted = attack.shape === "circles" && attack.centers === "targets"
        const points = shape === "strip" ? [at(length)] : targeted ? valid.map(({ x, y }) => ({ x, y })) : [origin]
        const spikes = attack.shape === "circles" && attack.spikes
        rotation.strike = { kind, name, shape, spikes, origin, angle, points, length, radius, duration, remaining: duration }
        if (this.nav) {
            const warning = rotation.strike
            const humans = valid.filter(v=>v.control instanceof AdventureController && !v.frozen && !v.rooted && !v.moveLocked)
            for (let variant=0; variant<8; variant++) {
                if (attack.shape === 'strip' && attack.layout) {
                    warning.lanes = undefined
                    warning.lanes = lanes(warning,this.center,attack.layout==='grid',rotation.enraged,Math.floor((rotation.index-1)/this.pattern.length)+variant,attack.wide)
                }
                clipIce(warning,this.walls)
                if (humans.every(
                    (v) =>
                        !hit(warning, v) ||
                        exits(warning, v, 8).some(
                             (q) => distance(v, q) < (v.speed * training.speedFactor * (v.webbed ? .4 : 1) * duration) / 1000 && this.nav!.clear(v, q, bodyExtentsOf(v)),
                        ),
                )) break
                if (variant === 7) {
                    rotation.strike = undefined
                    rotation.cooldown = 220
                    return
                }
                if (targeted) warning.points = points.map(p=>({x:p.x+radius*Math.cos(variant),y:p.y+radius*Math.sin(variant)}))
                else if (shape==='cone'||(attack.shape==='strip'&&attack.layout)) warning.angle += Math.PI/4
            }
        } else clipIce(rotation.strike, this.walls)
        this.animate(animation, duration)
    }
}

export function drawStrike(g: Phaser.GameObjects.Graphics, s: Strike, stencil = false) {
    if (s.lanes) {
        for (const line of s.lanes) drawStrike(g, { ...line, remaining: s.remaining }, stencil)
        return
    }
    const { origin: o, radius: r, angle: a } = s
    g.lineStyle(3, 0xffc076).fillStyle(0xff3827, 0.16 + 0.35 * (1 - s.remaining / s.duration))
    if (s.regions) {
        for (const poly of s.regions) {
            if (!stencil) g.beginPath()
            g.moveTo(poly[0].x,poly[0].y)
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
        if (!stencil) g.beginPath()
        g.moveTo(o.x + x, o.y + y)
            .lineTo(p.x + x, p.y + y)
            .lineTo(p.x - x, p.y - y)
            .lineTo(o.x - x, o.y - y)
            .closePath()
            .fillPath()
            .strokePath()
    } else
        for (const p of s.points) {
            if (stencil) {
                g.moveTo(p.x+r,p.y).arc(p.x,p.y,r,0,Math.PI*2).closePath().fillPath()
                continue
            }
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
                if (s.regions && !s.regions.some(region => {
                    const piece = {...s, regions:[region]}
                    return hit(piece,{x:base-7,y:y+10}) && hit(piece,{x:base+7,y:y+10}) && hit(piece,{x:base+i*10,y:top})
                })) continue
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
