import { afterParry } from "../components/BasicAttackDefense"
import { Game } from "../../scenes/Game"
import { resolution, windup, type Resolution } from "../../systems/Audio/ArcaneAudio"
import { during, occurrenceId } from "../../systems/Audio/CombatAudio"
import { sustain } from "../../systems/Audio/IceLightningAudio"
import { RobiltonGravityArrowFx } from "../../fx/RobiltonGravityArrowFx"
import { RobiltonGravityOrbsFx } from "../../fx/RobiltonGravityOrbsFx"
import { RobiltonNeutronStarFx } from "../../fx/RobiltonNeutronStarFx"
import { RobiltonNeutronExplosionFx } from "../../fx/RobiltonNeutronExplosionFx"
import { RobiltonBlackHoleFx } from "../../fx/RobiltonBlackHoleFx"
import { combatDelta, combatNow } from "../../systems/CombatClock"
import { Projectile } from "../../objects/Projectile/Projectile"
import { attackVariantAt } from "../AttackVariant"
import { Character } from "../character/Character"
import { Creature } from "../Creature"
import {
    calculateRobiltonBlackHolePullStrength,
    calculateRobiltonBlackHoleRadius,
    calculateRobiltonCastDuration,
    calculateRobiltonExplosionDamage,
    calculateRobiltonExplosionRadius,
    calculateRobiltonGravityOrbDamage,
    calculateRobiltonStarRadius,
    ROBILTON_ATTACK_PROJECTILE_SPEED,
    ROBILTON_BLACK_HOLE_DURATION_MS,
    ROBILTON_NEUTRON_STAR_SPEED,
    robiltonCastingFrameRate,
} from "./RobiltonNeutronStar"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"

interface GravityOrbState {
    stacks: number
    visual: RobiltonGravityOrbsFx
    removeListeners: () => void
}

import { sweepZone } from "../../systems/Adventure/Heroes/AdventureRangedEffects"
import { canReach } from "../../systems/Adventure/Heroes/AdventureRangedGeometry"
type ZoneWithBody = Phaser.GameObjects.Zone & { body?: Phaser.Physics.Arcade.Body }
type RoundFxObject = Phaser.GameObjects.GameObject & { scene?: Phaser.Scene }

const attackProjectileHitboxSize = 12
const neutronProjectileHitboxSize = 20

type GravityFlight = { x: number; y: number; angle: number; remaining: number }
export class Robilton extends Character {
    private channel?: { until: number; multiplier: number; radius: number; duration: number }
    private holes = new Set<{ x: number; y: number; until: number; radius: number; strength: number }>()
    private flying = new Map<
        Phaser.GameObjects.Zone,
        { angle: number; timer: Phaser.Time.TimerEvent; target?: Creature; multiplier: number; radius: number }
    >()
    gravity(ids: Map<Creature, string>) {
        const remaining = (until: number) => Math.max(1, until - this.scene.combatClock.nowMs)
        return {
            marks: [...this.gravityOrbs].map(([t, s]) => ({ target: ids.get(t), stacks: s.stacks })),
            channel: this.channel && {
                multiplier: this.channel.multiplier,
                radius: this.channel.radius,
                duration: this.channel.duration,
                remaining: remaining(this.channel.until),
            },
            holes: [...this.holes].map(({ until, ...h }) => ({ ...h, remaining: remaining(until) })),
            flying: [...this.flying].map(([z, f]) => ({
                x: z.x,
                y: z.y,
                angle: f.angle,
                remaining: f.timer.getRemaining(),
                target: f.target ? ids.get(f.target) : undefined,
                multiplier: f.multiplier,
                radius: f.radius,
            })),
        }
    }
    resumeGravity(s: ReturnType<Robilton["gravity"]>, units: Map<string, Creature>) {
        for (const m of s.marks) {
            const t = units.get(m.target!)
            if (t?.active) for (let i = 0; i < m.stacks; i++) this.addGravityOrb(t)
        }
        for (const h of s.holes) this.createBlackHole(h.x, h.y, h)
        for (const f of s.flying) {
            if (f.target) {
                const t = units.get(f.target)
                if (t?.active) this.launchGravityArrow(t, f)
            } else this.releaseNeutronStar(f.multiplier, f.radius, f)
        }
        if (s.channel && this.active) {
            this.casting = true
            this.startChanneling()
            this.playCastingAnimation()
            this.channelNeutronStar(s.channel.multiplier, s.channel)
        }
    }
    static override readonly profile: CreatureProfileOverrides = {
        baseAttackSpeed: 1,
        baseSpeed: 105,
        baseAttackDamage: 18,
        baseAttackRange: 4,
        baseMaxHealth: 220,
        baseMaxMana: 150,
        baseAbilityPower: 50,
        abilityName: "Estrela de Nêutrons",
    }

    private gravityOrbs = new Map<Creature, GravityOrbState>()

    private readonly activeFxCleanups = new Set<() => void>()

    /** Attacks Robilton played (`getAttackingAnimation`); visual only, never reset by stats. */
    private attacksPlayed = 0

    constructor(scene: Game, id: string) {
        super(scene, "robilton", id)
        scene.events.once("shutdown", this.shutdownFx)
    }

    static override describeAbility(sheet: CharacterSheet): string {
        return `Robilton dispara flechas arcanas à distância. Cada ataque aplica um [primary.main:Orbe de Gravidade] ao alvo.

Ao conjurar [primary.main:${sheet.abilityName}], Robilton canaliza uma estrela roxa por um tempo reduzido pela velocidade de ataque, então a dispara contra o alvo. A estrela explode causando [info.main:${Math.round(
            calculateRobiltonExplosionDamage(sheet.abilityPower),
        )} (200% AP)] de dano sombrio em área, detona Orbes de Gravidade dos inimigos atingidos causando [info.main:${Math.round(
            calculateRobiltonGravityOrbDamage(sheet.abilityPower, 1),
        )} (12% AP)] de dano sombrio por stack, e cria um buraco negro por [primary.main:1 segundo] que puxa inimigos para o centro.`
    }

    /** Alternate per unit without advancing the gameplay RNG. */
    override getAttackingAnimation(): string {
        return attackVariantAt(this.attacksPlayed++)
    }

    override landAttack(): void {
        const target = this.target
        // The attack clip can reach its impact after round resources were disposed.
        if (this.scene.state !== "fighting" || !target?.active || !this.active) return

        this.launchGravityArrow(target)
    }

    override castAbility(multiplier = 1): boolean | void {
        const target = this.getCastTarget()
        if (!target) {
            this.target = undefined
            return false
        }

        this.casting = true
        this.target = target
        this.updateFacingDirection()
        this.startChanneling()
        this.playCastingAnimation()
        this.channelNeutronStar(multiplier)
    }

    override refreshStats(): void {
        super.refreshStats()
        this.cleanupActiveFx()
        this.clearGravityOrbs()
        this.gainMana(this.maxMana * 0.3)
    }

    private trackRoundFx<T extends RoundFxObject>(object: T): T {
        this.scene.perRoundFx.add(object)
        return object
    }

    private destroyRoundFx(object: RoundFxObject): void {
        if (object.scene) object.destroy()
    }

    private launchGravityArrow(target: Creature, saved?: GravityFlight): void {
        const hitbox = this.scene.add.zone(
            saved?.x ?? this.x,
            saved?.y ?? this.y - 16,
            attackProjectileHitboxSize,
            attackProjectileHitboxSize,
        ) as ZoneWithBody

        let cleaned = false
        let overlap: { destroy(): void } | undefined
        let lifespanTimer: Phaser.Time.TimerEvent | undefined

        this.trackRoundFx(hitbox)

        this.scene.physics.add.existing(hitbox)

        const body = hitbox.body
        if (!body) {
            this.destroyRoundFx(hitbox)

            return
        }

        body.allowGravity = false
        body.setCircle(attackProjectileHitboxSize / 2)
        const angle = saved?.angle ?? Phaser.Math.Angle.Between(hitbox.x, hitbox.y, target.x, target.y - 12)
        const visual = new RobiltonGravityArrowFx(this.scene, hitbox, angle, this.depth + 10)
        let stopFlight:(()=>void)|undefined

        const cleanup = () => {
            if (cleaned) return
            cleaned = true
            stopFlight?.()
            visual.destroy()
            this.scene.events.off("gamestate", cleanup)
            target.off("destroy", cleanup)
            this.flying.delete(hitbox)
            target.off("died", cleanup)
            overlap?.destroy()
            lifespanTimer?.remove(false)
            this.activeFxCleanups.delete(cleanup)

            if (hitbox.active) this.destroyRoundFx(hitbox)
        }
        const hitTarget = () => {
            if (cleaned) return
            const defense = target?.active && this.combat.canLandAttack(target) ? target.defendBasicHit?.(this) : undefined
            if (defense?.kind === "dodge") return cleanup()
            if (target.active && this.active && this.beginBasicHit(target) && !cleaned) {
                const { value, crit } = this.calculateDamage(this.attackDamage)
                during(this,{specific:"massHit",victim:target},()=>target.takeDamage(afterParry(value, defense), this, "normal", crit, true, "Attack", "basic-attack"))
                this.onHit(target)
                this.addGravityOrb(target)
                if(this.gravityOrbs.has(target)) this.scene.audioDirector?.emit("massMark",target,this,false,target)
            }
            cleanup()
        }

        hitbox.once("destroy", () => {
            hitbox.active = false
            cleanup()
        })

        this.scene.events.once("gamestate", cleanup)
        target.once("destroy", cleanup)
        if (this.control) target.once("died", cleanup)
        overlap = this.control
            ? sweepZone(this, body, target, hitTarget, cleanup)
            : this.scene.physics.add.overlap(hitbox, target, hitTarget)
        lifespanTimer = this.scene.time.delayedCall(saved?.remaining ?? 1500, () => cleanup())
        if (this.control) this.flying.set(hitbox, { target, angle, timer: lifespanTimer, multiplier: 1, radius: 0 })
        this.activeFxCleanups.add(cleanup)

        this.scene.physics.velocityFromRotation(angle, ROBILTON_ATTACK_PROJECTILE_SPEED, body.velocity)
        if(!saved) stopFlight=windup(this,"massArrow",target)
    }

    private addGravityOrb(target: Creature): void {
        const existing = this.gravityOrbs.get(target)
        if (existing) {
            existing.stacks += 1
            existing.visual.add()
            return
        }

        // Preserve the original phase draw even on a lethal attack.
        const seed = this.control ? this.gravityOrbs.size * 2.4 : Phaser.Math.FloatBetween(0, Math.PI * 2)
        if (!target.active || !this.active || this.scene.state !== "fighting") return
        const cleanup = () => {
            this.consumeGravityOrbs(target)
        }
        const state: GravityOrbState = {
            stacks: 1,
            visual: new RobiltonGravityOrbsFx(target, seed),
            removeListeners: () => {
                state.visual.destroy()
                target.off("died", cleanup)
                target.off("destroy", cleanup)
            },
        }

        target.once("died", cleanup)
        target.once("destroy", cleanup)
        if (!this.gravityOrbs.size) this.scene.events.once("gamestate", this.clearOnRoundEnd)
        this.gravityOrbs.set(target, state)
    }

    private readonly clearOnRoundEnd = () => this.clearGravityOrbs()
    private clearGravityOrbs(): void {
        this.scene.events.off("gamestate", this.clearOnRoundEnd)
        for (const state of this.gravityOrbs.values()) {
            state.removeListeners()
        }
        this.gravityOrbs.clear()
    }

    private consumeGravityOrbs(target: Creature): number {
        const state = this.gravityOrbs.get(target)
        if (!state) return 0

        state.removeListeners()
        this.gravityOrbs.delete(target)
        if (!this.gravityOrbs.size) this.scene.events.off("gamestate", this.clearOnRoundEnd)
        return state.stacks
    }

    private getCastTarget(): Creature | undefined {
        if (this.control) return this.target && canReach(this, this.target) ? this.target : undefined
        if (this.target?.active && this.target.canBeTargeted) return this.target

        this.newTarget()
        return this.target?.active && this.target.canBeTargeted ? this.target : undefined
    }

    private playCastingAnimation(): void {
        const key = `${this.getAnimationTextureName()}-casting-${this.facing}`
        // One loop per channel, whatever the frame count of the visual playing.
        const frameCount = this.scene.anims.get(key)?.frames.length ?? 0
        this.play(
            { key, frameRate: robiltonCastingFrameRate(frameCount, calculateRobiltonCastDuration(this.getAttackingSpeed())), repeat: -1 },
            true,
        )
    }

    private channelNeutronStar(multiplier: number, saved?: { radius: number; remaining: number; duration: number }): void {
        const finalRadius = saved?.radius ?? calculateRobiltonStarRadius(this.abilityPower)
        const duration = saved?.remaining ?? calculateRobiltonCastDuration(this.getAttackingSpeed())
        if (this.control)
            this.channel = {
                until: this.scene.combatClock.nowMs + duration,
                multiplier,
                radius: finalRadius,
                duration: saved?.duration ?? duration,
            }
        const visual = new RobiltonNeutronStarFx(this.scene, this, finalRadius, this.depth + 12)
        const stopStart=saved?undefined:windup(this,"massStart",this.target)
        const until=combatNow(this.scene,this.scene.time.now)+duration
        const stopCharge=sustain(this,"massPull",this,()=>Phaser.Math.Clamp(
            1-(until-combatNow(this.scene,this.scene.time.now))/Math.max(1,saved?.duration??duration),0,1))
        let cleaned = false
        let tween: Phaser.Tweens.Tween | undefined

        const cleanup = (release = false) => {
            if (cleaned) return
            cleaned = true
            this.scene.events.off("gamestate", stopChannel)
            stopStart?.()
            stopCharge()
            releaseRound()
            this.channel = undefined
            this.activeFxCleanups.delete(stopChannel)

            if (tween) {
                tween.stop()
                this.scene.tweens.remove(tween)
                tween = undefined
            }

            this.off("died", stopChannel)
            this.off("frozen", stopChannel)
            visual.destroy()
            this.stopChanneling()
            this.casting = false
            if (this.active && release) this.releaseNeutronStar(multiplier, finalRadius)
        }
        const stopChannel = () => cleanup(false)
        const releaseRound = this.scene.onRoundDispose(stopChannel)

        this.once("died", stopChannel)
        this.once("frozen", stopChannel)
        this.scene.events.once("gamestate", stopChannel)
        this.activeFxCleanups.add(stopChannel)

        tween = this.scene.tweens.addCounter({
            from: saved ? 1 - duration / saved.duration : 0,
            to: 1,
            duration,
            ease: "Sine.easeInOut",
            onUpdate: (activeTween: Phaser.Tweens.Tween) => {
                const progress = activeTween.getValue() as number
                visual.progress = progress
            },
            onComplete: () => cleanup(true),
            onStop: () => cleanup(false),
        })
    }

    private releaseNeutronStar(multiplier: number, starRadius: number, saved?: GravityFlight): void {
        const target = saved ? this : this.getCastTarget()
        if (!target) return

        if (!saved) {
            this.target = target
            this.updateFacingDirection()
        }
        const startX = saved?.x ?? this.x
        const startY = saved?.y ?? this.y - 24
        const hitbox = this.scene.add.zone(startX, startY, neutronProjectileHitboxSize, neutronProjectileHitboxSize) as ZoneWithBody

        let cleaned = false
        let overlap: { destroy(): void } | undefined
        let wallCollider: Phaser.Physics.Arcade.Collider | undefined
        let lifespanTimer: Phaser.Time.TimerEvent | undefined

        this.trackRoundFx(hitbox)

        this.scene.physics.add.existing(hitbox)

        const body = hitbox.body
        if (!body) {
            this.destroyRoundFx(hitbox)

            return
        }

        body.allowGravity = false
        body.setCircle(neutronProjectileHitboxSize / 2)
        const angle = saved?.angle ?? Phaser.Math.Angle.Between(startX, startY, target.x, target.y - 12)
        const visual = new RobiltonNeutronStarFx(this.scene, hitbox, starRadius, this.depth + 14, true)
        const stopFlight=saved?undefined:windup(this,"massFlight",target,hitbox)
        const detonate = (detonationX = hitbox.x, detonationY = hitbox.y) => {
            if (cleaned) return
            cleanup()
            if (!this.active || this.scene.state !== "fighting") return
            this.detonations.set(hitbox, resolution("massCollapse", occurrenceId(hitbox)))
            this.detonateNeutronStar(detonationX, detonationY, multiplier, hitbox)
        }
        const detonateOnEnemy = (_hitbox: unknown, enemyObject: unknown) => {
            const enemy = enemyObject as Creature
            if (!enemy.active || !enemy.canBeTargeted) return

            detonate(enemy.x, enemy.y)
        }

        const cleanup = () => {
            if (cleaned) return
            cleaned = true
            stopFlight?.()
            visual.destroy()
            this.scene.events.off("gamestate", cleanup)
            overlap?.destroy()
            this.flying.delete(hitbox)
            wallCollider?.destroy()
            lifespanTimer?.remove(false)
            this.activeFxCleanups.delete(cleanup)

            if (hitbox.active) this.destroyRoundFx(hitbox)
        }

        hitbox.once("destroy", () => {
            hitbox.active = false
            cleanup()
        })

        this.scene.events.once("gamestate", cleanup)
        if (this.control)
            overlap = sweepZone(
                this,
                body,
                undefined,
                (t) => detonateOnEnemy(hitbox, t),
                (p) => detonate(p.x, p.y),
            )
        else {
            overlap = this.scene.physics.add.overlap(hitbox, this.getEnemyTeam(), detonateOnEnemy)
            wallCollider = this.scene.physics.add.collider(hitbox, this.scene.walls, () => detonate())
        }
        lifespanTimer = this.scene.time.delayedCall(saved?.remaining ?? 2200, detonate)
        if (this.control) this.flying.set(hitbox, { angle, timer: lifespanTimer, multiplier, radius: starRadius })
        this.activeFxCleanups.add(cleanup)

        this.scene.physics.velocityFromRotation(angle, ROBILTON_NEUTRON_STAR_SPEED, body.velocity)
    }
    private readonly detonations = new WeakMap<object, Resolution>()

    private announceCollapse(star: object, x: number, y: number): void {
        const decision = this.detonations.get(star)
        this.scene.audioDirector?.emit("massCollapse", { x, y }, this, false, undefined, occurrenceId(star), undefined, undefined, undefined, decision)
    }

    private detonateNeutronStar(x: number, y: number, multiplier: number, star?: object): void {
        if (!this.active || this.scene.state !== "fighting") return

        const radius = calculateRobiltonExplosionRadius(this.abilityPower)
        if (star) this.announceCollapse(star, x, y)
        let consumed=false
        const affected = this.getEnemyTeam()
            .getChildren(true, true)
            .filter(
                (enemy) =>
                    enemy.active &&
                    enemy.canBeTargeted &&
                    Phaser.Math.Distance.Between(x, y, enemy.x, enemy.y) <= radius &&
                    this.control?.clearLine({ x, y }, enemy) !== false,
            )

        for (const enemy of affected) {
            if (this.scene.state !== "fighting") return

            const { value, crit } = this.calculateDamage(calculateRobiltonExplosionDamage(this.abilityPower, multiplier))
            enemy.takeDamage(value, this, "dark", crit, true, this.abilityName)
            if (this.scene.state !== "fighting") break

            const stacks = this.consumeGravityOrbs(enemy)
            if (stacks > 0 && enemy.active) {
                if(!consumed) this.scene.audioDirector?.emit("massBreak",enemy,this,false,enemy)
                consumed=true
                const orbDamage = this.calculateDamage(calculateRobiltonGravityOrbDamage(this.abilityPower, stacks, multiplier))
                enemy.takeDamage(orbDamage.value, this, "dark", orbDamage.crit, true, `${this.abilityName}: Orbes de Gravidade`)
                if (this.scene.state !== "fighting") break
            }
        }

        if (!this.active || (this.scene.state !== "fighting" && !this.scene.roundFlow.isEnding)) return
        new RobiltonNeutronExplosionFx(this.scene, x, y, radius, this.depth + 16)
        if (this.scene.state === "fighting") this.createBlackHole(x, y)
    }

    private createBlackHole(x: number, y: number, saved?: { remaining: number; radius: number; strength: number }): void {
        const radius = saved?.radius ?? calculateRobiltonBlackHoleRadius(this.abilityPower)
        const pullStrength = saved?.strength ?? calculateRobiltonBlackHolePullStrength(this.abilityPower)
        const remaining = saved?.remaining ?? ROBILTON_BLACK_HOLE_DURATION_MS
        const startedAt = combatNow(this.scene, this.scene.time.now) + remaining - ROBILTON_BLACK_HOLE_DURATION_MS
        const hole = { x, y, radius, strength: pullStrength, until: startedAt + ROBILTON_BLACK_HOLE_DURATION_MS }
        if (this.control) this.holes.add(hole)
        const stopHole=sustain(this,"massHole",hole)
        const visual = new RobiltonBlackHoleFx(this.scene, x, y, radius, this.depth + 12)
        let cleaned = false
        let timer: Phaser.Time.TimerEvent | undefined

        const updateBlackHole = (rawTime: number, rawDelta: number) => {
            // Same clock as the black hole's lifespan timer: both follow the game speed.
            const time = combatNow(this.scene, rawTime)
            const delta = combatDelta(this.scene, rawDelta)
            const progress = Phaser.Math.Clamp((time - startedAt) / ROBILTON_BLACK_HOLE_DURATION_MS, 0, 1)
            this.pullEnemiesToBlackHole(x, y, pullStrength, delta, radius)
            this.pullProjectilesToBlackHole(x, y, pullStrength, delta, radius)
            visual.sample(progress)
        }
        const cleanup = () => {
            if (cleaned) return
            cleaned = true
            this.holes.delete(hole)
            stopHole()
            this.scene.events.off("update", updateBlackHole)
            this.scene.events.off("gamestate", cleanup)
            releaseRound()
            timer?.remove(false)
            this.activeFxCleanups.delete(cleanup)
            visual.destroy()
        }

        const releaseRound = this.scene.onRoundDispose(cleanup)
        this.scene.events.on("update", updateBlackHole)
        this.scene.events.once("gamestate", cleanup)
        timer = this.scene.time.delayedCall(remaining, cleanup)
        this.activeFxCleanups.add(cleanup)
    }

    private pullEnemiesToBlackHole(x: number, y: number, pullStrength: number, delta: number, radius: number): void {
        const pullDistance = pullStrength * (delta / 1000)

        for (const enemy of this.getEnemyTeam().getChildren(true, true)) {
            if (!enemy.active || enemy.frozen) continue

            const distance = Phaser.Math.Distance.Between(enemy.x, enemy.y, x, y)
            if (distance <= 1) continue
            if (this.control && (!enemy.canBeTargeted || distance > radius || !this.control.clearLine(enemy, { x, y }))) continue

            const angle = Phaser.Math.Angle.Between(enemy.x, enemy.y, x, y)
            const step = Math.min(distance, pullDistance)
            enemy.setPosition(enemy.x + Math.cos(angle) * step, enemy.y + Math.sin(angle) * step)
        }
    }

    private pullProjectilesToBlackHole(x: number, y: number, pullStrength: number, delta: number, radius: number): void {
        const frameScale = delta / 1000
        const projectilePullStrength = pullStrength * 3

        for (const child of this.scene.children.list) {
            if (!(child instanceof Projectile)) continue
            if (!child.active || !child.body) continue
            if (this.control && (Math.hypot(child.x - x, child.y - y) > radius || !this.control.clearLine(child, { x, y }))) continue

            const angle = Phaser.Math.Angle.Between(child.x, child.y, x, y)
            child.body.velocity.x += Math.cos(angle) * projectilePullStrength * frameScale
            child.body.velocity.y += Math.sin(angle) * projectilePullStrength * frameScale
        }
    }

    private cleanupActiveFx(): void {
        for (const cleanup of [...this.activeFxCleanups]) {
            cleanup()
        }
        this.activeFxCleanups.clear()
        this.casting = false
        if (this.attackLocked || this.moveLocked || this.manaLocked) {
            this.stopChanneling()
        }
    }

    private readonly shutdownFx = () => {
        // Scene shutdown can still dispatch a listener removed by destroy() during the same emit.
        if (!this.scene) return
        this.cleanupActiveFx()
        this.clearGravityOrbs()
    }

    override destroy(fromScene?: boolean): void {
        if (!this.scene) return
        this.scene.events.off("shutdown", this.shutdownFx)
        this.shutdownFx()
        super.destroy(fromScene)
    }
}
