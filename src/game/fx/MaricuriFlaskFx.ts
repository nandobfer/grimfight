import type { Game } from "../scenes/Game"
import { maricuriVisuals } from "./visual/EffectVisualRegistry"

export type FlaskSize = "small" | "large"

interface Atlas {
    animations: { play: string[] }
    clips: { play: { fps: number; phases: [string, number][] } }
    meta: { logical: { w: number }; resolution: number }
}

/** One sampled sprite. Its controller owns the round lifetime, even if Phaser removes the sprite early. */
export abstract class AlchemyFx {
    protected readonly sprite: Phaser.GameObjects.Sprite
    protected atlas: Atlas
    private removed = false

    constructor(
        private readonly scene: Game,
        x: number,
        y: number,
        depth: number,
        visual: typeof maricuriVisuals.gas
    ) {
        this.sprite = scene.add.sprite(x, y, visual.textureKey, visual.firstFrame).setDepth(depth)
        visual.createAnimation(this.sprite)
        this.atlas = scene.textures.get(visual.textureKey).customData as Atlas
        scene.perRoundFx.add(this.sprite)
        this.sprite.once("destroy", () => {
            this.removed = true
        })
    }

    protected frame(progress: number) {
        const frames = this.atlas.animations.play
        this.sprite.setFrame(frames[Math.min(frames.length - 1, Math.floor(progress * frames.length))])
    }

    destroy() {
        if (this.removed) return
        this.removed = true
        this.scene.perRoundFx.remove(this.sprite, false, false)
        this.sprite.destroy()
    }
}

export class MaricuriFlaskFx extends AlchemyFx {
    private readonly primeAt: number
    private broken = false

    constructor(
        scene: Game,
        x: number,
        y: number,
        depth: number,
        private readonly size: FlaskSize,
        scale: number
    ) {
        super(scene, x, y, depth, maricuriVisuals[size])
        this.primeAt = this.atlas.clips.play.phases[1][1]
        this.sprite.setScale(scale / this.atlas.meta.resolution)
    }

    sample(x: number, y: number, phase: "flying" | "priming" | "bursting", progress: number, elapsed: number) {
        if (!this.sprite.active) return
        this.sprite.setPosition(x, y).setRotation(phase === "flying" ? elapsed * 0.02 : 0)
        if (phase === "bursting") {
            if (!this.broken) {
                this.broken = true
                const burst = this.size === "small" ? maricuriVisuals.smallBurst : maricuriVisuals.largeBurst
                this.sprite.setTexture(burst.textureKey, burst.firstFrame)
                burst.createAnimation(this.sprite)
                this.atlas = this.sprite.scene.textures.get(burst.textureKey).customData as Atlas
                this.sprite.setScale(1 / this.atlas.meta.resolution)
                return
            }
            this.frame(progress)
        } else {
            this.frame(phase === "flying" ? progress * this.primeAt : this.primeAt + progress * (1 - this.primeAt))
        }
    }
}
