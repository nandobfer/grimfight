import Phaser from "phaser"
import { rodolfoVisuals } from "./visual/EffectVisualRegistry"
import { FxLifecycle } from "./FxLifecycle"
import { Creature } from "../creature/Creature"
import { Game } from "../scenes/Game"
import { acquireDynamicLight, releaseDynamicLight, shouldAnimateDynamicLights } from "../systems/Graphics/SceneGraphics"

const chargeMs = 320
const totalMs = 620

/** A round-owned counter controls damage independently of the sampled artwork. */
export class RodolfoNukeFx {
    private readonly scene: Game
    private readonly caster: Creature
    private readonly x: number
    private readonly y: number
    private readonly baseDamage: number
    private readonly radius: number
    private readonly source: string

    private readonly controller: Phaser.GameObjects.Zone
    private readonly lifecycle: FxLifecycle
    private readonly sprite: Phaser.GameObjects.Sprite
    private frames: string[] = []
    private light?: Phaser.GameObjects.Light
    private tween?: Phaser.Tweens.Tween
    private lightTween?: Phaser.Tweens.Tween
    private cleaned = false
    private damaged = false

    private readonly stop = () => this.cleanup()

    /** A preset switch took the light back (already removed): drop its tween, keep the effect running unlit. */
    private readonly onLightRevoked = () => {
        if (this.lightTween) {
            this.lightTween.stop()
            this.scene.tweens.remove(this.lightTween)
            this.lightTween = undefined
        }
        this.light = undefined
    }

    constructor(caster: Creature, x: number, y: number, baseDamage: number, radius: number, source: string) {
        this.caster = caster
        this.scene = caster.scene
        this.x = x
        this.y = y
        this.baseDamage = baseDamage
        this.radius = radius
        this.source = source

        const depth = (this.scene.grid.worldToCell(x, y)?.row ?? 0) + 2
        this.controller = this.scene.add.zone(x, y, 1, 1)
        this.scene.perRoundFx.add(this.controller)
        this.lifecycle = new FxLifecycle(this.scene.events, () => {
            if (!this.damaged || !this.scene.roundFlow?.isEnding) return this.cleanup()
            // A lethal detonation enters idle synchronously, before the camera draws the blast.
            this.scene.events.once("render", this.stop)
            this.lifecycle.addDisposer(() => this.scene.events.off("render", this.stop))
        })
        this.lifecycle.start()
        const visual = rodolfoVisuals.ignition
        this.sprite = this.scene.add.sprite(x, y, visual.textureKey, visual.firstFrame).setDepth(depth)
        this.phase(visual, 1)

        this.light = acquireDynamicLight(this.scene, x, y, radius, 0xa855f7, 2, this.onLightRevoked)
        if (this.light && shouldAnimateDynamicLights(this.scene)) {
            this.lightTween = this.scene.tweens.add({
                targets: this.light,
                radius: { from: radius * 0.3, to: radius * 1.2 },
                intensity: { from: 2, to: 8 },
                duration: totalMs,
                ease: "Sine.easeIn",
            })
        }

        this.scene.events.once("shutdown", this.stop)
        this.controller.once("destroy", () => this.cleanup(false))

        this.tween = this.scene.tweens.addCounter({
            from: 0,
            to: 1,
            duration: totalMs,
            ease: "Sine.easeIn",
            onUpdate: (activeTween: Phaser.Tweens.Tween) => this.draw(activeTween.getValue() as number),
            onComplete: () => this.cleanup(),
            onStop: () => this.cleanup(),
        })
    }

    private phase(visual: typeof rodolfoVisuals.ignition, scale: number) {
        if (!this.sprite.scene) return
        this.sprite.setTexture(visual.textureKey, visual.firstFrame)
        visual.createAnimation(this.sprite)
        this.sprite.setScale(this.sprite.scaleX * scale)
        this.frames = (this.scene.textures.get(visual.textureKey).customData as { animations: { play: string[] } }).animations.play
    }

    private draw(progress: number): void {
        if (this.cleaned) return
        const chargeRatio = chargeMs / totalMs
        if (!this.damaged && progress >= chargeRatio) {
            this.phase(rodolfoVisuals.blast, this.radius / 80)
            this.damageEnemies()
        }
        if (!this.sprite.scene) return
        const t = this.damaged ? (progress - chargeRatio) / (1 - chargeRatio) : progress / chargeRatio
        this.sprite.setFrame(this.frames[Math.min(this.frames.length - 1, Math.floor(t * this.frames.length))])
    }

    private damageEnemies(): void {
        this.damaged = true

        for (const enemy of this.caster.getEnemyTeam().getChildren(true, true)) {
            if (!enemy.active || !enemy.canBeTargeted) continue
            if (Phaser.Math.Distance.Between(this.x, this.y, enemy.x, enemy.y) > this.radius) continue

            const { value, crit } = this.caster.calculateDamage(this.baseDamage)
            enemy.takeDamage(value, this.caster, "fire", crit, true, this.source)
        }
    }

    private cleanup(destroyController = true): void {
        if (this.cleaned) return

        this.cleaned = true
        this.lifecycle.release()
        this.scene.events.off("shutdown", this.stop)
        this.sprite.destroy()

        if (this.tween) {
            this.tween.stop()
            this.scene.tweens.remove(this.tween)
            this.tween = undefined
        }

        if (this.lightTween) {
            this.lightTween.stop()
            this.scene.tweens.remove(this.lightTween)
            this.lightTween = undefined
        }

        if (this.light) {
            releaseDynamicLight(this.scene, this.light)
            this.light = undefined
        }

        if (destroyController) {
            this.controller.destroy(true)
        }
    }
}
