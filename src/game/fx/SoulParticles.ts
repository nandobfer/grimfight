import type { Game } from "../scenes/Game"
import { FxSprite } from "./FxSprite"
import { necromancyVisuals } from "./visual/EffectVisualRegistry"

export class SoulParticles extends FxSprite {
    constructor(scene: Game, x: number, y: number, scale = 0.5) {
        super(scene, x, y, necromancyVisuals.souls.textureKey, 1)
        this.setScale(this.scaleX * scale)
        scene.perRoundFx?.add(this)
        this.addLightEffect({
            color: 0xb7ebff,
            intensity: 1.4,
            radius: 45,
            minRadius: 32,
            maxRadius: 45,
            minIntensity: 1,
            maxIntensity: 1.4,
            duration: 280,
        })
    }
}
