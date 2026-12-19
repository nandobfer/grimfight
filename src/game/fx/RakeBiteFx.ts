import type { Creature } from "../creature/Creature"
import { FxSprite } from "./FxSprite"
import { natureVisuals } from "./visual/EffectVisualRegistry"

export class RakeBiteFx extends FxSprite {
    constructor(victim: Creature) {
        super(victim.scene, victim.x, victim.y, natureVisuals.bite.textureKey, 1)
        this.setDepth(victim.depth + 10)
        this.scene.perRoundFx.add(this)
    }
}
