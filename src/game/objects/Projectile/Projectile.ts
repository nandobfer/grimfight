// src/objects/Arrow.ts
import Phaser from "phaser"
import { Game } from "../../scenes/Game"
import { Creature } from "../../creature/Creature"
import { DamageType } from "../../ui/DamageNumbers"
import { EventBus } from "../../tools/EventBus"
import { LightParams } from "../../fx/FxSprite"
import type { EffectAnimationConfig } from "../../fx/visual/EffectVisualDefinition"
import { EffectVisualRegistry } from "../../fx/visual/EffectVisualRegistry"
import { acquireDynamicLight, releaseDynamicLight, shouldAnimateDynamicLights } from "../../systems/Graphics/SceneGraphics"
import { PROJECTILE_WALL_LINGER_MS, ProjectileLifecycle, projectileFlightLimitMs, resolveWallPolicy } from "./ProjectileLifecycle"
import { visualShiftAt, type VisualShift } from "./ProjectileVisualShift"

export interface ProjectileVisualOptions {
    flipX?: boolean
    autoPlayVisual?: boolean
    animation?: EffectAnimationConfig
    /** Initial frame for atlas textures, so the sprite never starts with the whole page as its size. */
    frame?: string
}

export class Projectile extends Phaser.Physics.Arcade.Sprite {
    owner: Creature
    readonly sprite: string
    startX = 0
    startY = 0
    speed = 500
    damageType: DamageType
    destroyOnWallHit = false
    light?: Phaser.GameObjects.Light

    declare scene: Game
    declare body: Phaser.Physics.Arcade.Body

    alreadyOverlaped = new Set<Creature>()
    protected readonly lifecycle: ProjectileLifecycle
    private readonly onGameState = () => this.destroy()
    protected lightTween?: Phaser.Tweens.Tween
    private lightUpdateHandler?: () => void
    private fadeTween?: Phaser.Tweens.Tween
    private visualLaunch?: VisualShift
    private currentVisualShift: VisualShift = { x: 0, y: 0 }
    private launchAlpha?: number
    protected colliders: Phaser.Physics.Arcade.Collider[] = []

    constructor(scene: Game, x: number, y: number, owner: Creature, texture: string, damageType: DamageType, visualOptions: ProjectileVisualOptions = {}) {
        super(scene, x, y, texture, visualOptions.frame)
        this.sprite = texture
        this.scene = scene
        this.lifecycle = new ProjectileLifecycle(scene?.time, () => this.destroy())
        this.scene?.add.existing(this)
        this.scene?.physics.add.existing(this)
        this.scene?.projectiles?.add(this)
        if (visualOptions.flipX ?? true) {
            this.toggleFlipX()
        }
        this.setScale(0.1, 0.1)

        this.damageType = damageType

        this.setActive(false).setVisible(false)
        this.setDepth(1000) // over characters
        this.setCircle(2) // small hit circle; tweak as needed
        this.body.allowGravity = false

        this.owner = owner
        this.setPipeline("Light2D")

        const wallCollider = this.scene?.physics.add.collider(this, this.scene?.walls, () => {
            this.onHitWall()
        })
        if (wallCollider) this.colliders.push(wallCollider)

        const enemyTeam = owner.getEnemyTeam()
        const overlapTeam = this.scene?.physics.add.overlap(this, enemyTeam, (_arrow, enemyObj) => {
            this.handleOverlap(enemyObj as Creature)
        })
        if (overlapTeam) this.colliders.push(overlapTeam)
        const overlapMinions = this.scene?.physics.add.overlap(this, enemyTeam.minions, (_arrow, enemyObj) => {
            this.handleOverlap(enemyObj as Creature)
        })
        if (overlapMinions) this.colliders.push(overlapMinions)

        EventBus.once("gamestate", this.onGameState)

        // Every resource a projectile can hold is released through one idempotent path.
        // Group membership (projectiles / perRoundFx) is not removed here: Phaser groups drop
        // members on their own destroy event, and removing during `Group.clear` would skip siblings.
        this.lifecycle.track(() => EventBus.off("gamestate", this.onGameState))
        this.lifecycle.track(() => this.releaseColliders())
        this.lifecycle.track(() => this.releaseLight())
        this.lifecycle.track(() => this.stopFade())

        if (visualOptions.autoPlayVisual) {
            this.playRegisteredVisual(visualOptions.animation)
        }
    }

    protected playRegisteredVisual(config?: EffectAnimationConfig): string | undefined {
        const visual = EffectVisualRegistry.get(this.sprite)
        if (!visual) return undefined

        const animationKey = visual.createAnimation(this, config)
        this.play(animationKey)
        return animationKey
    }

    /** True while the projectile may still deal damage on contact. */
    protected canHit(enemy: Creature): boolean {
        return !this.lifecycle.disposed && this.active && !!enemy?.active && this.scene?.state === "fighting"
    }

    private handleOverlap(enemy: Creature) {
        if (!this.canHit(enemy)) return
        if (this.alreadyOverlaped.has(enemy)) return

        this.alreadyOverlaped.add(enemy)

        this.onHit(enemy)
    }

    fire(target: Creature, startX?: number, startY?: number) {
        const fromX = startX ?? this.owner.x
        const fromY = startY ?? this.owner.y
        const angle = Phaser.Math.Angle.Between(fromX, fromY, target.x, target.y)

        return this.fireAtAngle(angle, fromX, fromY)
    }

    /**
     * Common launch path for every projectile (targeted shots, volleys and ricochets).
     * A projectile that was already disposed never takes off again, and one launched
     * outside combat is discarded instead of flying into the next round.
     */
    fireAtAngle(angle: number, startX?: number, startY?: number): this {
        if (this.lifecycle.disposed || !this.scene || !this.body) return this

        if (this.scene.state !== "fighting") {
            this.destroy()
            return this
        }

        this.startX = startX ?? this.owner.x
        this.startY = startY ?? this.owner.y

        this.setPosition(this.startX, this.startY)
        this.setActive(true).setVisible(true)
        this.setRotation(angle)

        this.scene.physics.velocityFromRotation(angle, this.speed, this.body.velocity)
        this.lifecycle.armFlight(projectileFlightLimitMs(this.speed, this.maxFlightDistance()))

        return this
    }

    /**
     * Launches the projectile's light (and its drawing) from a point `(dx, dy)` world pixels away from
     * its physics body, such as the crossbow a sprite holds. The point converges onto the body's line
     * within `PROJECTILE_VISUAL_CONVERGENCE_DISTANCE` of flight (`visualShiftAt`). While the drawing is
     * off the body the projectile is not drawn (alpha 0): a projectile is only ever seen where it can
     * hit, so it never appears over an enemy it passes without hitting. Presentation only: the Arcade
     * body keeps the position, trajectory and overlaps it had, because the body offset takes back the
     * shift (Arcade places the body at `x + scaleX · (offset.x − displayOriginX)`, without rotation).
     * Call it after launching.
     */
    displaceVisual(dx: number, dy: number): this {
        if (this.lifecycle.disposed || !this.body || (dx === 0 && dy === 0)) return this
        this.visualLaunch = { x: dx, y: dy }
        this.launchAlpha ??= this.alpha
        this.setVisualShift({ x: dx, y: dy })
        return this
    }

    /** Offset currently drawn between the projectile and its body (zero once converged). */
    get visualShift(): VisualShift {
        return { ...this.currentVisualShift }
    }

    override preUpdate(time: number, delta: number) {
        super.preUpdate(time, delta)
        if (!this.visualLaunch) return
        const body = { x: this.x - this.currentVisualShift.x, y: this.y - this.currentVisualShift.y }
        this.setVisualShift(visualShiftAt(this.visualLaunch, Math.hypot(body.x - this.startX, body.y - this.startY)))
    }

    /** Puts the drawing back on the body (end of the convergence, or a wall stopping the flight). */
    protected settleVisual() {
        if (this.visualLaunch || this.currentVisualShift.x !== 0 || this.currentVisualShift.y !== 0) this.setVisualShift({ x: 0, y: 0 })
    }

    private setVisualShift(next: VisualShift) {
        const dx = next.x - this.currentVisualShift.x
        const dy = next.y - this.currentVisualShift.y
        this.currentVisualShift = { ...next }
        const onBody = next.x === 0 && next.y === 0
        if (onBody) this.visualLaunch = undefined
        if (this.launchAlpha !== undefined) {
            this.setAlpha(onBody ? this.launchAlpha : 0)
            if (onBody) this.launchAlpha = undefined
        }
        if (dx === 0 && dy === 0) return
        this.setPosition(this.x + dx, this.y + dy)
        if (this.body) this.body.setOffset(this.body.offset.x - dx / this.scaleX, this.body.offset.y - dy / this.scaleY)
    }

    /**
     * Places the sprite where its body is now. A wall contact runs inside the physics step: the body
     * was already moved and separated from the wall, the sprite only follows it at the end of the
     * step, and a disabled body (the projectile lodging in the wall) is skipped there.
     */
    private followBody() {
        const body = this.body
        if (!Number.isFinite(body?.position?.x) || !Number.isFinite(body?.position?.y)) return
        this.setPosition(body.position.x - this.scaleX * (body.offset.x - this.displayOriginX), body.position.y - this.scaleY * (body.offset.y - this.displayOriginY))
    }

    /** Longest straight line inside the visible arena. */
    protected maxFlightDistance(): number {
        const camera = this.scene?.cameras?.main
        if (!camera) return 0

        return Math.hypot(camera.width, camera.height)
    }

    onHit(target: Creature) {
        this.owner?.onAttackLand(this.damageType, target)
        this.destroy()
    }

    onHitWall() {
        if (!this.lifecycle.claimWallHit()) return
        // Stopped where its body is: the drawing (and the hit FX) lodge there too.
        this.settleVisual()
        this.followBody()

        this.scene?.onHitFx(this.damageType, this.x, this.y)

        if (resolveWallPolicy(this.destroyOnWallHit) === "destroy") {
            this.destroy(true)
            return
        }

        this.stickInWall()
    }

    /** Leaves the projectile lodged in the wall, inert, and fades it out. */
    protected stickInWall() {
        this.setVelocity(0)
        if (this.body) this.body.enable = false
        this.releaseColliders()
        this.releaseLight()
        this.setActive(false)
        // Out of the interceptable projectiles, but still owned by the floor cleanup while it fades.
        this.scene?.projectiles?.remove(this)
        this.scene?.perRoundFx?.add(this)

        this.fadeTween = this.scene?.tweens.add({
            targets: this,
            alpha: 0,
            duration: PROJECTILE_WALL_LINGER_MS,
            ease: "Quad.easeIn",
        })
        this.lifecycle.armLinger(PROJECTILE_WALL_LINGER_MS)
    }

    /** Dynamic light within the scene budget; without a slot the projectile flies unlit. */
    addLightEffect(lightParams: LightParams) {
        // A preset switch may take the light back mid-flight: release tween and listener, keep flying.
        const onRevoked = () => {
            if (this.light === light) this.releaseLight()
        }
        const light = acquireDynamicLight(this.scene, this.x, this.y, lightParams.radius, lightParams.color, lightParams.intensity, onRevoked)
        if (light) {
            this.light = light
            if (shouldAnimateDynamicLights(this.scene)) {
                this.lightTween = this.scene.tweens.add({
                    targets: light,
                    radius: { from: lightParams.minRadius, to: lightParams.maxRadius },
                    intensity: { from: lightParams.minIntensity, to: lightParams.maxIntensity },
                    duration: lightParams.duration,
                    yoyo: lightParams.yoyo ?? true,
                    repeat: lightParams.repeat ?? -1,
                    ease: "Sine.easeInOut",
                })
            }

            this.lightUpdateHandler = () => {
                if (this.active && this.light) {
                    this.light.setPosition(this.x, this.y)
                }
            }
            this.scene.events.on("update", this.lightUpdateHandler)
        }
    }

    protected releaseColliders() {
        for (const collider of this.colliders) {
            try {
                collider.destroy()
            } catch {}
        }
        this.colliders.length = 0
    }

    protected releaseLight() {
        const scene = this.scene || this.owner?.scene
        if (this.lightUpdateHandler) {
            scene?.events.off("update", this.lightUpdateHandler)
            this.lightUpdateHandler = undefined
        }
        if (this.lightTween) {
            this.lightTween.stop()
            scene?.tweens.remove(this.lightTween)
            this.lightTween = undefined
        }
        if (this.light) {
            releaseDynamicLight(scene, this.light)
            this.light = undefined
        }
    }

    private stopFade() {
        if (!this.fadeTween) return

        this.fadeTween.stop()
        this.scene?.tweens.remove(this.fadeTween)
        this.fadeTween = undefined
    }

    destroy(fromScene?: boolean): void {
        if (this.lifecycle.disposed) return

        this.lifecycle.dispose()
        super.destroy(fromScene)
    }
}
