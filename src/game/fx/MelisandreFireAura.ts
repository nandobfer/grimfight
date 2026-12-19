import type { Creature } from "../creature/Creature"
import { EventBus } from "../tools/EventBus"
import { FxLifecycle } from "./FxLifecycle"
import { fireVisuals } from "./visual/EffectVisualRegistry"

/** FireEmpowerment owns the clock, including refreshes and expiration. */
export class MelisandreFireAura {
    private readonly sprite: Phaser.GameObjects.Sprite
    private readonly frames: Phaser.Animations.AnimationFrame[]
    private readonly fps: number
    private readonly baseScale: number
    private readonly lifecycle = new FxLifecycle(EventBus, () => this.destroy())
    private index = 0

    constructor(private readonly target: Creature) {
        const { scene } = target
        const visual = fireVisuals.empowerment
        const sprite = this.sprite = scene.add.sprite(target.x, target.y, visual.textureKey, visual.firstFrame)
        const animation = scene.anims.get(visual.createAnimation(sprite))
        this.frames = animation.frames
        this.fps = animation.frameRate
        this.baseScale = sprite.scaleX
        this.follow()
        scene.perRoundFx.add(sprite)
        this.lifecycle.start()
        sprite.once("destroy", () => this.lifecycle.release())
        const shutdown = () => this.destroy()
        scene.events.once("shutdown", shutdown)
        scene.events.on("postupdate", this.follow)
        this.lifecycle.addDisposer(() => {
            scene.events.off("shutdown", shutdown)
            scene.events.off("postupdate", this.follow)
        })
    }

    // Arcade commits the beneficiary's movement after its status tick.
    private readonly follow = () => {
        const { target, sprite } = this
        sprite.setPosition(target.x, target.y - 18)
        sprite.setScale(this.baseScale * Math.max(0.75, Math.abs(target.scaleX || target.scale || 1)))
        if (sprite.depth !== target.depth + 2) sprite.setDepth(target.depth + 2)
    }

    update(elapsedMs: number): void {
        if (this.lifecycle.isReleased) return
        const next = Math.floor(elapsedMs * this.fps / 1000) % this.frames.length
        if (next === this.index) return
        this.index = next
        this.sprite.setFrame(this.frames[next].textureFrame)
    }

    destroy(): void {
        if (this.lifecycle.isReleased) return
        this.lifecycle.release()
        this.sprite.destroy()
    }
}
