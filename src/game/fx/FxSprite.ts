// src/game/FireHit.ts
import Phaser from "phaser"
import { Game } from "../scenes/Game"
import { EventBus } from "../tools/EventBus"
import { FxLifecycle, registerLightResources } from "./FxLifecycle"
import { Creature } from "../creature/Creature"
import { EffectVisualRegistry } from "./visual/EffectVisualRegistry"
import { acquireDynamicLight, releaseDynamicLight, shouldAnimateDynamicLights } from "../systems/Graphics/SceneGraphics"

export interface LightParams {
    color: number
    radius: number
    intensity: number
    minIntensity?: number
    maxIntensity?: number
    duration?: number
    repeat?: number
    minRadius?: number
    maxRadius?: number
    yoyo?: boolean
}

export class FxSprite extends Phaser.Physics.Arcade.Sprite {
    light?: Phaser.GameObjects.Light
    lightTween?: Phaser.Tweens.Tween
    protected colliders: Phaser.Physics.Arcade.Collider[] = []
    sprite: string
    frameRate = 15
    declare scene: Game
    target?: Creature
    frameIndexCallback?: number
    /** End conditions (round end, max lifetime) and owned resources, released once on destroy. */
    readonly lifecycle = new FxLifecycle(EventBus, () => this.onLifecycleEnd())

    protected onLifecycleEnd() {
        this.cleanup()
    }

    /** `frame` sets the initial atlas frame, so the sprite and its body never start with the whole page as their size. */
    constructor(scene: Game, x: number, y: number, sprite: string, scale: number, target?: Creature, frame?: string) {
        super(scene, x, y, sprite, frame ?? EffectVisualRegistry.get(sprite)?.firstFrame)

        this.target = target
        this.sprite = sprite
        this.scene.add.existing(this)
        this.scene.physics.add.existing(this)
        // const characterInPosition = this.scene.grid.
        this.setDepth(this.depth + 1) // Make sure it appears above the character
        const currentRow = this.scene.usesBoard === false ? this.y / 64 : this.scene.grid.worldToCell(this.x, this.y)?.row
        if (currentRow && this.active) {
            this.setDepth(currentRow + 1)
        }
        this.setScale(scale)
        this.initAnimation()

        this.setPipeline("Light2D")

        if (this.target) {
            const target = this.target
            target.on("move", this.followCharacter, this)
            this.lifecycle.addDisposer(() => target.off("move", this.followCharacter, this))
        }
        this.lifecycle.start()

        this.once("animationcomplete", () => {
            this.onAnimationComplete()
        })
        // An animation stopped before completing never fires `animationcomplete`: end the
        // effect right away instead of waiting for the round end or the max lifetime.
        this.once("animationstop", () => {
            this.onAnimationInterrupted()
        })

        this.on("animationupdate", this.onAnimationUpdate, this)
    }

    /** Guarantees the FX ends by itself even if its animation never completes. */
    setMaxLifetime(maxLifetimeMs: number) {
        this.lifecycle.setMaxLifetime(this.scene.time, maxLifetimeMs)
        return this
    }

    /** Overlap tracked in `colliders`, so it is destroyed together with the effect. */
    protected addOverlap(other: Phaser.Types.Physics.Arcade.ArcadeColliderType, callback: Phaser.Types.Physics.Arcade.ArcadePhysicsCallback) {
        const collider = this.scene.physics.add.overlap(this, other, callback)
        this.colliders.push(collider)
        return collider
    }

    onAnimationComplete() {
        this.cleanup()
    }

    onAnimationInterrupted() {
        this.cleanup()
    }

    onAnimationUpdate(animation: Phaser.Animations.Animation, frame: Phaser.Animations.AnimationFrame) {
        try {
            if (frame.index === this.frameIndexCallback) {
                // Owned by the lifecycle: an FX ended before the clock dispatches it
                // (interrupted animation, round end) never runs the callback.
                this.lifecycle.delayedCall(this.scene.time, 0, () => this.executeFrameCallback())
            }
        } catch (error) {}
    }

    // to be overriden by subclasses
    executeFrameCallback() {}

    initAnimation() {
        const visual = EffectVisualRegistry.get(this.sprite)
        if (visual) {
            this.play(visual.createAnimation(this, visual.authoredTiming ? undefined : { frameRate: this.frameRate }))
            return
        }

        if (!this.scene.anims.exists(this.sprite)) {
            this.scene.anims.create({
                key: this.sprite,
                frames: this.anims.generateFrameNumbers(this.sprite),
                frameRate: this.frameRate,
                repeat: 0,
            })
        }

        this.play(this.texture)
    }

    followCharacter(creature: Creature) {
        this.setPosition(creature.x, creature.y)
        // this.body?.reset(x, y)
    }

    cleanup() {
        if (!this.scene) return
        this.target?.off("move", this.followCharacter, this)
        this.off("animationupdate", this.onAnimationUpdate, this)
        this.destroy(true)
    }

    /** Dynamic light within the scene budget; without a slot the effect simply runs unlit. */
    addLightEffect(lightParams: LightParams) {
        let lightTween: Phaser.Tweens.Tween | undefined
        // A preset switch may take the light back while the effect lives: drop the tween and the reference.
        const onRevoked = () => {
            if (lightTween) {
                lightTween.stop()
                this.scene?.tweens.remove(lightTween)
            }
            if (this.lightTween === lightTween) this.lightTween = undefined
            if (this.light === light) this.light = undefined
        }
        const light = acquireDynamicLight(this.scene, this.x, this.y, lightParams.radius, lightParams.color, lightParams.intensity, onRevoked)
        if (!light) return
        this.light = light

        // store tween so we can stop/remove it on destroy to avoid leaks
        lightTween = shouldAnimateDynamicLights(this.scene)
            ? this.scene.tweens.add({
                  targets: light,
                  radius: { from: lightParams.minRadius, to: lightParams.maxRadius },
                  intensity: { from: lightParams.minIntensity, to: lightParams.maxIntensity },
                  duration: lightParams.duration,
                  yoyo: lightParams.yoyo ?? true,
                  repeat: lightParams.repeat ?? -1,
                  ease: "Sine.easeInOut",
              })
            : undefined
        this.lightTween = lightTween

        registerLightResources(this.lifecycle, this.scene, light, lightTween, undefined, () => {
            if (this.lightTween === lightTween) this.lightTween = undefined
            if (this.light === light) this.light = undefined
        })
    }

    override preUpdate(time: number, delta: number): void {
        super.preUpdate(time, delta)
        if (this.light && this.active) this.syncLightBeforePhysics()
    }

    protected syncLightBeforePhysics() {
        this.light?.setPosition(this.x, this.y)
    }

    protected releaseOverlaps(): void {
        if (this.colliders.length) {
            for (const c of this.colliders) {
                try {
                    c.destroy()
                } catch {}
            }
            this.colliders.length = 0
        }
    }

    override destroy(fromScene = true): void {
        this.lifecycle.release()
        this.target?.off("move", this.followCharacter, this)
        this.releaseOverlaps()
        // stop/remove tween first
        if (this.lightTween) {
            this.lightTween.stop()
            this.scene?.tweens.remove(this.lightTween)
            this.lightTween = undefined
        }
        if (this.light) {
            releaseDynamicLight(this.scene, this.light)
            this.light = undefined
        }
        super.destroy(fromScene)
    }
}
