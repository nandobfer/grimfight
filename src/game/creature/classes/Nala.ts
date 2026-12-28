import { follow,signal } from "../../systems/Audio/PoisonAbilityAudio"
import { during } from "../../systems/Audio/CombatAudio"
import { NalaSerpentFx } from "../../fx/NalaSerpentFx"
import { NalaSerpentSplashFx } from "../../fx/NalaSerpentSplashFx"
import { Arrow } from "../../objects/Projectile/Arrow"
import { Dot } from "../../objects/StatusEffect/Dot"
import { Game } from "../../scenes/Game"
import { combatDelta } from "../../systems/CombatClock"
import { EventBus } from "../../tools/EventBus"
import { attackVariantAt } from "../AttackVariant"
import { Character } from "../character/Character"
import { Creature } from "../Creature"
import {
    NALA_SERPENT_COUNT,
    NALA_SERPENT_SPAWN_RISE,
    NALA_SERPENT_DOT_AD_RATIO_PER_TICK,
    NALA_SERPENT_DOT_AP_RATIO_PER_TICK,
    NALA_SERPENT_DOT_DURATION_MS,
    NALA_SERPENT_DOT_TICK_RATE_MS,
    NALA_SERPENT_DURATION_MS,
    NALA_SERPENT_HOMING_DELAY_MS,
    NALA_SERPENT_IMPACT_AD_RATIO,
    NALA_SERPENT_IMPACT_AP_RATIO,
    calculateNalaSerpentDotTickDamage,
    calculateNalaSerpentDotTotalRawDamage,
    calculateNalaSerpentImpactDamage,
} from "./NalaSerpents"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"

const serpentHitboxSize = 14
const serpentInitialSpeed = 210
const serpentHomingSpeed = 340
const serpentTurnLerp = 0.24

import { sweepZone } from "../../systems/Adventure/Heroes/AdventureRangedEffects"
type ZoneWithBody = Phaser.GameObjects.Zone & { body?: Phaser.Physics.Arcade.Body }
type RoundFxObject = Phaser.GameObjects.GameObject & { scene?: Phaser.Scene }

class NalaHomingSerpent {
    private readonly hitbox: ZoneWithBody
    private readonly visual?: NalaSerpentFx
    private readonly stopAudio?:()=>void
    private readonly colliders: { destroy(): void }[] = []
    private lifespanTimer?: Phaser.Time.TimerEvent
    private cleaned = false
    private elapsed = 0
    private currentAngle: number

    private readonly onOwnerDestroy = () => this.cleanup()

    private readonly update = (_time: number, delta: number) => {
        if (this.cleaned || !this.hitbox.active || !this.owner.active || this.owner.scene.state !== "fighting") {
            this.cleanup()
            return
        }

        this.elapsed += combatDelta(this.scene, delta)

        if (this.elapsed >= NALA_SERPENT_HOMING_DELAY_MS) {
            const target = this.getHomingTarget()
            if (!target) {
                this.cleanup()
                return
            }

            const targetAngle = Phaser.Math.Angle.Between(this.hitbox.x, this.hitbox.y, target.x, target.y)
            this.currentAngle = Phaser.Math.Angle.RotateTo(this.currentAngle, targetAngle, serpentTurnLerp)
            this.scene.physics.velocityFromRotation(this.currentAngle, serpentHomingSpeed, this.hitbox.body?.velocity)
        }
    }

    private readonly present = () => {
        if (!this.cleaned) this.visual?.update(this.hitbox.x, this.hitbox.y, this.currentAngle, this.elapsed)
    }

    private readonly onRoundStateChange = () => this.cleanup()
    private readonly onZoneDestroy = () => this.cleanup(true)

    constructor(
        private readonly scene: Game,
        private readonly owner: Nala,
        x: number,
        y: number,
        angle: number,
        private readonly index: number,
        private readonly multiplier: number,
        private readonly onCleanup: () => void,
        private readonly salvo:object,
        elapsed = 0,
    ) {
        this.currentAngle = angle
        this.hitbox = scene.add.zone(x, y, serpentHitboxSize, serpentHitboxSize) as ZoneWithBody

        this.trackRoundFx(this.hitbox)
        scene.physics.add.existing(this.hitbox)

        const body = this.hitbox.body
        if (!body) {
            this.cleanup()
            return
        }

        body.allowGravity = false
        body.setCircle(serpentHitboxSize / 2)
        scene.physics.velocityFromRotation(
            angle,
            elapsed >= NALA_SERPENT_HOMING_DELAY_MS ? serpentHomingSpeed : serpentInitialSpeed,
            body.velocity,
        )

        if (owner.control)
            this.colliders.push(
                sweepZone(
                    owner,
                    body,
                    undefined,
                    (t) => this.onHit(t),
                    () => this.cleanup(),
                ),
            )
        else {
            this.addOverlap(owner.getEnemyTeam())
            this.addOverlap(owner.getEnemyTeam().minions)
        }

        this.elapsed = elapsed
        this.lifespanTimer = scene.time.addEvent({ delay: Math.max(1, NALA_SERPENT_DURATION_MS - elapsed), callback: () => this.cleanup() })
        scene.events.on("update", this.update)
        EventBus.once("gamestate", this.onRoundStateChange)
        owner.once("destroy", this.onOwnerDestroy)

        try {
            this.visual = new NalaSerpentFx(scene, x, y, angle, index, owner.depth + 10)
        } catch {
            // Missing flight art must not cancel an armed Zone or the rest of the volley.
        }
        if (this.visual) scene.events.on("postupdate", this.present)
        this.stopAudio=follow(owner,"snakeFlow",salvo,this.hitbox,this.visual?.head)
        scene.events.once("shutdown", this.onRoundStateChange)
        scene.events.once("destroy", this.onRoundStateChange)
        this.hitbox.once("destroy", this.onZoneDestroy)
    }

    snapshot() {
        return {
            x: this.hitbox.x,
            y: this.hitbox.y,
            elapsed: this.elapsed,
            index: this.index,
            angle: this.currentAngle,
            multiplier: this.multiplier,
        }
    }
    cleanup(zoneDestroying = false): void {
        if (this.cleaned) return
        this.cleaned = true
        this.stopAudio?.()

        this.scene.events.off("update", this.update)
        this.scene.events.off("postupdate", this.present)
        this.scene.events.off("shutdown", this.onRoundStateChange)
        this.scene.events.off("destroy", this.onRoundStateChange)
        this.hitbox.off("destroy", this.onZoneDestroy)
        EventBus.off("gamestate", this.onRoundStateChange)
        this.owner.off("destroy", this.onOwnerDestroy)

        if (this.lifespanTimer) {
            this.lifespanTimer.remove(false)
            this.lifespanTimer = undefined
        }

        for (const collider of this.colliders) {
            collider.destroy()
        }
        this.colliders.length = 0

        this.visual?.destroy()
        if (!zoneDestroying) this.destroyRoundFx(this.hitbox)
        this.onCleanup()
    }

    private addOverlap(group: Phaser.GameObjects.Group): void {
        const overlap = this.scene.physics.add.overlap(this.hitbox, group, (_hitbox, enemyObj) => {
            const enemy = enemyObj as Creature
            if (!enemy.active || this.cleaned) return

            this.onHit(enemy)
        })
        this.colliders.push(overlap)
    }

    private onHit(target: Creature): void {
        // Arcade resolves overlaps before postUpdate synchronizes the Zone.
        const { x, y } = this.hitbox.body!.center
        const impact = this.owner.calculateDamage(
            calculateNalaSerpentImpactDamage(this.owner.attackDamage, this.owner.abilityPower, this.multiplier),
        )
        during(this.owner,{victim:target,specific:"snakeBite",point:{x,y},occurrence:this.salvo},()=>
            target.takeDamage(impact.value, this.owner, "poison", impact.crit, true, this.owner.abilityName))

        new Dot({
            damageType: "poison",
            duration: NALA_SERPENT_DOT_DURATION_MS,
            target,
            tickDamage: calculateNalaSerpentDotTickDamage(this.owner.attackDamage, this.owner.abilityPower, this.multiplier),
            tickRate: NALA_SERPENT_DOT_TICK_RATE_MS,
            user: this.owner,
            abilityName: this.owner.abilityName,
        }).start()

        try {
            new NalaSerpentSplashFx(this.scene, x, y, this.currentAngle, this.owner.depth + 11)
        } catch {
            // The hit and poison are complete even if the contact atlas is unavailable.
        } finally {
            this.cleanup()
        }
    }

    private getHomingTarget(): Creature | undefined {
        const c = this.owner.control
        if (c) {
            const valid = (t: Creature) => c.local?.(t) && c.clearLine(this.hitbox, t)
            if (this.owner.target && valid(this.owner.target)) return this.owner.target
            const distance = (t: Creature) => Math.hypot(t.x - this.hitbox.x, t.y - this.hitbox.y)
            return this.owner
                .getEnemyTeam()
                .getChildren(true, true)
                .filter(valid)
                .sort((a, b) => distance(a) - distance(b))[0]
        }
        if (this.owner.target?.active) return this.owner.target
        return this.owner.getClosestEnemy()
    }

    private trackRoundFx<T extends RoundFxObject>(object: T): T {
        this.scene.perRoundFx.add(object)
        return object
    }

    private destroyRoundFx(object: RoundFxObject): void {
        this.scene.perRoundFx.remove(object, false, false)
        if (object.scene) {
            object.destroy(true)
        }
    }
}

export class Nala extends Character {
    static override readonly profile: CreatureProfileOverrides = {
        baseAttackSpeed: 1.05,
        baseAttackDamage: 18,
        baseAttackRange: 4,
        baseMaxHealth: 220,
        baseMaxMana: 80,
        baseAbilityPower: 45,
        baseManaPerSecond: 6,
        abilityName: "Serpent Volley",
    }

    readonly flying = new Set<NalaHomingSerpent>()
    private readonly serpentCleanups = new Set<() => void>()
    /** Attacks Nala played (`getAttackingAnimation`); visual only, never reset by stats. */
    private attacksPlayed = 0

    constructor(scene: Game, id: string) {
        super(scene, "nala", id)
    }

    static override describeAbility(sheet: CharacterSheet): string {
        const impactDamage = Math.round(calculateNalaSerpentImpactDamage(sheet.attackDamage, sheet.abilityPower))
        const dotDamage = Math.round(calculateNalaSerpentDotTotalRawDamage(sheet.attackDamage, sheet.abilityPower))
        const dotTicks = NALA_SERPENT_DOT_DURATION_MS / NALA_SERPENT_DOT_TICK_RATE_MS
        const dotAdRatio = Math.round(NALA_SERPENT_DOT_AD_RATIO_PER_TICK * dotTicks * 100)
        const dotApRatio = Math.round(NALA_SERPENT_DOT_AP_RATIO_PER_TICK * dotTicks * 100)

        return `Fires [primary.main:${NALA_SERPENT_COUNT} homing venom snakes] in random directions. Each snake deals [info.main:${impactDamage} poison damage] on impact ([error.main:${Math.round(
            NALA_SERPENT_IMPACT_AD_RATIO * 100,
        )}% AD] + [info.main:${Math.round(
            NALA_SERPENT_IMPACT_AP_RATIO * 100,
        )}% AP]) and applies [info.main:${dotDamage} poison damage] over time ([error.main:${dotAdRatio}% AD] + [info.main:${dotApRatio}% AP]).`
    }

    /** Alternate per unit without advancing the gameplay RNG. */
    override getAttackingAnimation(): string {
        return attackVariantAt(this.attacksPlayed++)
    }

    override landAttack(): void {
        const target = this.target
        if (!target?.active || !this.active) return

        new Arrow(this.scene, this.x, this.y, this).fire(target)
    }

    override castAbility(multiplier = 1): boolean | void {
        if (!this.active || !this.target?.active) return false

        this.casting = true
        this.playCastingAnimation()

        const baseAngle = Phaser.Math.Angle.Between(this.x, this.y, this.target.x, this.target.y)

        const salvo={}
        signal(this,"snakeCast",this,this.target,salvo)
        for (let index = 0; index < NALA_SERPENT_COUNT; index++) {
            const angle = baseAngle + Phaser.Math.FloatBetween(-0.9, 0.9)
            this.launchSerpent({ x: this.x, y: this.y - NALA_SERPENT_SPAWN_RISE, angle, index, multiplier, elapsed: 0 },salvo)
        }
        this.casting = false
    }
    launchSerpent({ x, y, angle, index, multiplier, elapsed }: ReturnType<NalaHomingSerpent["snapshot"]>,salvo:object=this) {
        let cleanup = () => {}
        const serpent = new NalaHomingSerpent(
            this.scene,
            this,
            x,
            y,
            angle,
            index,
            multiplier,
            () => {
                this.flying.delete(serpent)
                this.serpentCleanups.delete(cleanup)
            },
            salvo,elapsed,
        )
        this.flying.add(serpent)
        cleanup = () => {
            serpent.cleanup()
            this.serpentCleanups.delete(cleanup)
        }
        this.serpentCleanups.add(cleanup)
    }

    override refreshStats(): void {
        this.cleanupSerpents()
        super.refreshStats()
        this.gainMana(this.maxMana * 0.3)
    }

    override destroy(fromScene?: boolean): void {
        this.cleanupSerpents()
        super.destroy(fromScene)
    }

    private cleanupSerpents(): void {
        for (const cleanup of [...this.serpentCleanups]) {
            cleanup()
        }
        this.serpentCleanups.clear()
    }

    private playCastingAnimation(): void {
        const key = `${this.getAnimationTextureName()}-casting-${this.facing}`
        this.play({ key, frameRate: 14, repeat: 0 }, true)
    }
}
