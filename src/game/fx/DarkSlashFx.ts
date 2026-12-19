import { FxSprite } from "./FxSprite"
import type { Creature } from "../creature/Creature"
import { necromancyVisuals } from "./visual/EffectVisualRegistry"

export class DarkSlashFx extends FxSprite {
    constructor(target: Creature) {
        super(target.scene, target.x, target.y, necromancyVisuals.slash.textureKey, 1, target)
        this.setScale(this.scaleX * 0.4)
    }
}
