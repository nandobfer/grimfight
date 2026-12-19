import { FxSprite } from "./FxSprite"
import type { Game } from "../scenes/Game"
import { necromancyVisuals } from "./visual/EffectVisualRegistry"

export class MagicCircleFx extends FxSprite {
    constructor(scene: Game, x: number, y: number) {
        super(scene, x, y, necromancyVisuals.circle.textureKey, 1)
        this.setScale(this.scaleX * 0.5)

        this.addLightEffect({
            // The light sits at the summon’s feet. Keep its silhouette legible in WebGL.
            color: 0xad7aff,
            intensity: 2,
            radius: 45,
            duration: 100,
        })
    }
}
