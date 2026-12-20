import { Game } from "../../scenes/Game"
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

type ZoneWithBody = Phaser.GameObjects.Zone & { body?: Phaser.Physics.Arcade.Body }
type RoundFxObject = Phaser.GameObjects.GameObject & { scene?: Phaser.Scene }

const attackProjectileHitboxSize = 12
const neutronProjectileHitboxSize = 20

export class Robilton extends Character {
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

    private launchGravityArrow(target: Creature): void {
        const hitbox = this.scene.add.zone(this.x, this.y - 16, attackProjectileHitboxSize, attackProjectileHitboxSize) as ZoneWithBody

        let cleaned = false
        let overlap: Phaser.Physics.Arcade.Collider | undefined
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
        const angle = Phaser.Math.Angle.Between(hitbox.x, hitbox.y, target.x, target.y - 12)
        const visual = new RobiltonGravityArrowFx(this.scene, hitbox, angle, this.depth + 10)

        const cleanup = () => {
            if (cleaned) return
            cleaned = true
            visual.destroy()
            this.scene.events.off("gamestate", cleanup)
            target.off("destroy", cleanup)
            overlap?.destroy()
            lifespanTimer?.remove(false)
            this.activeFxCleanups.delete(cleanup)

            if (hitbox.active) this.destroyRoundFx(hitbox)
        }
        const hitTarget = () => {
            if (cleaned) return
            if (target.active && this.active && this.beginBasicHit(target) && !cleaned) {
                const { value, crit } = this.calculateDamage(this.attackDamage)
                target.takeDamage(value, this, "normal", crit, true, "Attack", "basic-attack")
                this.onHit(target)
                this.addGravityOrb(target)
            }
            cleanup()
        }

        hitbox.once("destroy", () => {
            hitbox.active = false
            cleanup()
        })

        this.scene.events.once("gamestate", cleanup)
        target.once("destroy", cleanup)
        overlap = this.scene.physics.add.overlap(hitbox, target, hitTarget)
        lifespanTimer = this.scene.time.delayedCall(1500, () => cleanup())
        this.activeFxCleanups.add(cleanup)

        this.scene.physics.velocityFromRotation(angle, ROBILTON_ATTACK_PROJECTILE_SPEED, body.velocity)
    }

    private addGravityOrb(target: Creature): void {
        const existing = this.gravityOrbs.get(target)
        if (existing) {
            existing.stacks += 1
            existing.visual.add()
            return
        }

        // Preserve the original phase draw even on a lethal attack.
        const seed = Phaser.Math.FloatBetween(0, Math.PI * 2)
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

    private channelNeutronStar(multiplier: number): void {
        const finalRadius = calculateRobiltonStarRadius(this.abilityPower)
        const duration = calculateRobiltonCastDuration(this.getAttackingSpeed())
        const visual = new RobiltonNeutronStarFx(this.scene, this, finalRadius, this.depth + 12)
        let cleaned = false
        let tween: Phaser.Tweens.Tween | undefined

        const cleanup = (release = false) => {
            if (cleaned) return
            cleaned = true
            this.scene.events.off("gamestate", stopChannel)
            releaseRound()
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
            from: 0,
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

    private releaseNeutronStar(multiplier: number, starRadius: number): void {
        const target = this.getCastTarget()
        if (!target) return

        this.target = target
        this.updateFacingDirection()
        const startX = this.x
        const startY = this.y - 24
        const hitbox = this.scene.add.zone(startX, startY, neutronProjectileHitboxSize, neutronProjectileHitboxSize) as ZoneWithBody

        let cleaned = false
        let overlap: Phaser.Physics.Arcade.Collider | undefined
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
        const angle = Phaser.Math.Angle.Between(startX, startY, target.x, target.y - 12)
        const visual = new RobiltonNeutronStarFx(this.scene, hitbox, starRadius, this.depth + 14, true)
        const detonate = (detonationX = hitbox.x, detonationY = hitbox.y) => {
            if (cleaned) return
            cleanup()
            this.detonateNeutronStar(detonationX, detonationY, multiplier)
        }
        const detonateOnEnemy = (_hitbox: unknown, enemyObject: unknown) => {
            const enemy = enemyObject as Creature
            if (!enemy.active || !enemy.canBeTargeted) return

            detonate(enemy.x, enemy.y)
        }

        const cleanup = () => {
            if (cleaned) return
            cleaned = true
            visual.destroy()
            this.scene.events.off("gamestate", cleanup)
            overlap?.destroy()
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
        overlap = this.scene.physics.add.overlap(hitbox, this.getEnemyTeam(), detonateOnEnemy)
        wallCollider = this.scene.physics.add.collider(hitbox, this.scene.walls, () => detonate())
        lifespanTimer = this.scene.time.delayedCall(2200, detonate)
        this.activeFxCleanups.add(cleanup)

        this.scene.physics.velocityFromRotation(angle, ROBILTON_NEUTRON_STAR_SPEED, body.velocity)
    }
    private detonateNeutronStar(x: number, y: number, multiplier: number): void {
        if (!this.active || this.scene.state !== "fighting") return

        const radius = calculateRobiltonExplosionRadius(this.abilityPower)
        const affected = this.getEnemyTeam()
            .getChildren(true, true)
            .filter((enemy) => enemy.active && enemy.canBeTargeted && Phaser.Math.Distance.Between(x, y, enemy.x, enemy.y) <= radius)

        for (const enemy of affected) {
            if (this.scene.state !== "fighting") return

            const { value, crit } = this.calculateDamage(calculateRobiltonExplosionDamage(this.abilityPower, multiplier))
            enemy.takeDamage(value, this, "dark", crit, true, this.abilityName)
            if (this.scene.state !== "fighting") break

            const stacks = this.consumeGravityOrbs(enemy)
            if (stacks > 0 && enemy.active) {
                const orbDamage = this.calculateDamage(calculateRobiltonGravityOrbDamage(this.abilityPower, stacks, multiplier))
                enemy.takeDamage(orbDamage.value, this, "dark", orbDamage.crit, true, `${this.abilityName}: Orbes de Gravidade`)
                if (this.scene.state !== "fighting") break
            }
        }

        if (!this.active || (this.scene.state !== "fighting" && !this.scene.roundFlow.isEnding)) return
        new RobiltonNeutronExplosionFx(this.scene, x, y, radius, this.depth + 16)
        if (this.scene.state === "fighting") this.createBlackHole(x, y)
    }

    private createBlackHole(x: number, y: number): void {
        const radius = calculateRobiltonBlackHoleRadius(this.abilityPower)
        const pullStrength = calculateRobiltonBlackHolePullStrength(this.abilityPower)
        const startedAt = combatNow(this.scene, this.scene.time.now)
        const visual = new RobiltonBlackHoleFx(this.scene, x, y, radius, this.depth + 12)
        let cleaned = false
        let timer: Phaser.Time.TimerEvent | undefined

        const updateBlackHole = (rawTime: number, rawDelta: number) => {
            // Same clock as the black hole's lifespan timer: both follow the game speed.
            const time = combatNow(this.scene, rawTime)
            const delta = combatDelta(this.scene, rawDelta)
            const progress = Phaser.Math.Clamp((time - startedAt) / ROBILTON_BLACK_HOLE_DURATION_MS, 0, 1)
            this.pullEnemiesToBlackHole(x, y, pullStrength, delta)
            this.pullProjectilesToBlackHole(x, y, pullStrength, delta)
            visual.sample(progress)
        }
        const cleanup = () => {
            if (cleaned) return
            cleaned = true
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
        timer = this.scene.time.delayedCall(ROBILTON_BLACK_HOLE_DURATION_MS, cleanup)
        this.activeFxCleanups.add(cleanup)
    }

    private pullEnemiesToBlackHole(x: number, y: number, pullStrength: number, delta: number): void {
        const pullDistance = pullStrength * (delta / 1000)

        for (const enemy of this.getEnemyTeam().getChildren(true, true)) {
            if (!enemy.active || enemy.frozen) continue

            const distance = Phaser.Math.Distance.Between(enemy.x, enemy.y, x, y)
            if (distance <= 1) continue

            const angle = Phaser.Math.Angle.Between(enemy.x, enemy.y, x, y)
            const step = Math.min(distance, pullDistance)
            enemy.setPosition(enemy.x + Math.cos(angle) * step, enemy.y + Math.sin(angle) * step)
        }
    }

    private pullProjectilesToBlackHole(x: number, y: number, pullStrength: number, delta: number): void {
        const frameScale = delta / 1000
        const projectilePullStrength = pullStrength * 3

        for (const child of this.scene.children.list) {
            if (!(child instanceof Projectile)) continue
            if (!child.active || !child.body) continue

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
