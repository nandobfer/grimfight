import { iceVisuals } from "./visual/EffectVisualRegistry"
import { spikeSize } from "./IceCombatGeometry"
import { FxSprite } from "./FxSprite"
import { Game } from "../scenes/Game"
import { Creature } from "../creature/Creature"

export class IceSpike extends FxSprite {
    constructor(scene: Game, target: Creature) {
        super(scene, target.x, target.y, iceVisuals.icespike.textureKey, 1)
        const { width, height } = spikeSize(target)
        this.setScale(width / this.width, height / this.height)
        this.setRotation(-Math.PI / 2)
        this.addLightEffect({
            color: 0x66ddff,
            intensity: 10,
            radius: 45,
            duration: 300,
        })
    }
}
