import type { Creature } from "../creature/Creature"
import { FxSprite } from "./FxSprite"
import { natureVisuals } from "./visual/EffectVisualRegistry"

export class DruidMistFx extends FxSprite {
    constructor(owner: Creature) {
        super(owner.scene, owner.x, owner.y, natureVisuals.mist.textureKey, 1)
        this.setScale(this.scaleX * owner.scale)
        this.setDepth(owner.depth + 1)
        this.scene.perRoundFx.add(this)
    }
}
