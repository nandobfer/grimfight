import type { Game } from "../scenes/Game"
import { EventBus } from "../tools/EventBus"
import { FxLifecycle } from "./FxLifecycle"
import { iceVisuals } from "./visual/EffectVisualRegistry"
import { NOVA_FRONT_RATIO } from "./NovaGeometry"

/** A sampled atlas: the combat counter supplies both the distance and the phase. */
export class FreezingNovaFx {
    private readonly sprite: Phaser.GameObjects.Sprite
    private readonly frames: string[]
    private readonly sourceRadius: number
    private readonly lifecycle = new FxLifecycle(EventBus, () => this.destroy())

    constructor(scene: Game, x: number, y: number, depth: number) {
        const visual = iceVisuals.freezingNova
        const sprite = this.sprite = scene.add.sprite(x, y, visual.textureKey, visual.firstFrame)
        visual.createAnimation(sprite)
        const { animations, meta } = scene.textures.get(visual.textureKey).customData as {
            animations: { play: string[] }
            meta: { logical: { w: number }; resolution: number }
        }
        this.frames = animations.play
        this.sourceRadius = meta.logical.w * meta.resolution * NOVA_FRONT_RATIO
        sprite.setDepth(depth)
        sprite.setScale(0)
        scene.perRoundFx.add(sprite)
        this.lifecycle.start()
        sprite.once("destroy", () => this.lifecycle.release())
        const shutdown = () => this.destroy()
        scene.events.once("shutdown", shutdown)
        this.lifecycle.addDisposer(() => scene.events.off("shutdown", shutdown))
    }

    sample(x: number, y: number, radius: number, progress: number) {
        if (this.lifecycle.isReleased) return
        const index = Math.min(this.frames.length - 1, Math.floor(progress * this.frames.length))
        this.sprite.setFrame(this.frames[index])
        this.sprite.setPosition(x, y)
        this.sprite.setScale(radius / this.sourceRadius)
    }

    destroy() {
        if (this.lifecycle.isReleased) return
        this.lifecycle.release()
        this.sprite.destroy()
    }
}
