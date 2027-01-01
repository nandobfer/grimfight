import type { Creature } from "../creature/Creature"
import { FxSprite } from "./FxSprite"
import { natureVisuals } from "./visual/EffectVisualRegistry"

export class SilvanoFx extends FxSprite {
    constructor(
        owner: Creature,
        readonly effect: "call" | "dive" | "fury" | "grief",
    ) {
        super(
            owner.scene,
            owner.x,
            owner.y,
            natureVisuals[effect].textureKey,
            1,
            effect === "fury" || effect === "grief" ? owner : undefined,
        )
        this.setDepth(owner.depth + 4)
        owner.scene.perRoundFx.add(this)
    }
}
