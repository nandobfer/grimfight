import type { Game } from "../scenes/Game"
import { AlchemyFx } from "./MaricuriFlaskFx"
import { gasScale } from "./MaricuriFxGeometry"
import { maricuriVisuals } from "./visual/EffectVisualRegistry"

export class MaricuriGasCloudFx extends AlchemyFx {
    private readonly offset: number

    constructor(scene: Game, x: number, y: number, depth: number, radius: number) {
        super(scene, x, y, depth, maricuriVisuals.gas)
        const { logical, resolution } = this.atlas.meta
        this.sprite.setScale(gasScale(radius, logical.w, resolution))
        this.offset = (Math.abs(31 * x + 17 * y) % 97) / 97
    }

    sample(age: number, duration: number) {
        if (!this.sprite.active) return
        this.frame(((age * this.atlas.clips.play.fps) / 1000 / this.atlas.animations.play.length + this.offset) % 1)
        this.sprite.setAlpha(0.9 - 0.48 * (age / duration) ** 3)
    }
}
