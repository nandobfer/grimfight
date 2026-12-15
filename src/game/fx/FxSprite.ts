// src/game/FireHit.ts
import Phaser from "phaser"
import { Game, GameState } from "../scenes/Game"
import { EventBus } from "../tools/EventBus"
import { Creature } from "../creature/Creature"
import { EffectVisualRegistry } from "./visual/EffectVisualRegistry"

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
    lifetimeTimer?: Phaser.Time.TimerEvent

    constructor(scene: Game, x: number, y: number, sprite: string, scale: number, target?: Creature) {
        super(scene, x, y, sprite)

        this.target = target
        this.sprite = sprite
        this.scene.add.existing(this)
        this.scene.physics.add.existing(this)
        // const characterInPosition = this.scene.grid.
        this.setDepth(this.depth + 1) // Make sure it appears above the character
        const currentRow = this.scene.grid.worldToCell(this.x, this.y)?.row
        if (currentRow && this.active) {
            this.setDepth(currentRow + 1)
        }
        this.setScale(scale)
        this.initAnimation()

        this.setPipeline("Light2D")

        this.target?.on("move", this.followCharacter, this)
        EventBus.on("gamestate", this.onGameState, this)

        this.once("animationcomplete", () => {
            this.onAnimationComplete()
        })

        this.on("animationupdate", this.onAnimationUpdate, this)
    }

    onGameState(state: GameState) {
        if (state === "idle") {
            this.cleanup()
        }
    }

    /** Guarantees the FX ends by itself even if its animation never completes. */
    setMaxLifetime(maxLifetimeMs: number) {
        this.lifetimeTimer?.remove(false)
        this.lifetimeTimer = this.scene.time.delayedCall(maxLifetimeMs, () => this.cleanup())
        return this
    }

    onAnimationComplete() {
        this.cleanup()
    }

    onAnimationUpdate(animation: Phaser.Animations.Animation, frame: Phaser.Animations.AnimationFrame) {
        try {
            if (frame.index === this.frameIndexCallback) {
                this.scene.time.delayedCall(0, () => {
                    this.executeFrameCallback()
                })
            }
        } catch (error) {}
    }

    // to be overriden by subclasses
    executeFrameCallback() {}

    initAnimation() {
        const visual = EffectVisualRegistry.get(this.sprite)
        if (visual) {
            this.play(visual.createAnimation(this, { frameRate: this.frameRate }))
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
        if (this.scene) {
            this.target?.off("move", this.followCharacter, this)
            this.off("animationupdate", this.onAnimationUpdate, this)
        }
        this.destroy(true)
    }

    addLightEffect(lightParams: LightParams) {
        if (this.scene.lights) {
            this.light = this.scene.lights.addLight(this.x, this.y, lightParams.radius, lightParams.color, lightParams.intensity)
            // store tween so we can stop/remove it on destroy to avoid leaks
            this.lightTween = this.scene.tweens.add({
                targets: this.light,
                radius: { from: lightParams.minRadius, to: lightParams.maxRadius },
                intensity: { from: lightParams.minIntensity, to: lightParams.maxIntensity },
                duration: lightParams.duration,
                yoyo: lightParams.yoyo ?? true,
                repeat: lightParams.repeat ?? -1,
                ease: "Sine.easeInOut",
            })

            const handleUpdate = () => {
                if (this.active && this.light) {
                    this.light.setPosition(this.x, this.y)
                }
            }
            this.scene.events.on("update", handleUpdate)
            this.once("destroy", () => {
                this.scene.events.off("update", handleUpdate)
                // stop tweening orphaned objects
                if (this.lightTween) {
                    this.lightTween.stop()
                    this.scene.tweens.remove(this.lightTween)
                    this.lightTween = undefined
                }
                this.light = undefined
            })
        }
    }

    override destroy(fromScene = true): void {
        EventBus.off("gamestate", this.onGameState, this)
        if (this.lifetimeTimer) {
            this.lifetimeTimer.remove(false)
            this.lifetimeTimer = undefined
        }
        // destroy any tracked colliders first
        if (this.colliders.length) {
            for (const c of this.colliders) {
                try {
                    c.destroy()
                } catch {}
            }
            this.colliders.length = 0
        }
        // stop/remove tween first
        if (this.lightTween) {
            this.lightTween.stop()
            this.scene?.tweens.remove(this.lightTween)
            this.lightTween = undefined
        }
        if (this.light) {
            this.scene?.lights.removeLight(this.light)
            this.light = undefined
        }
        super.destroy(fromScene)
    }
}
