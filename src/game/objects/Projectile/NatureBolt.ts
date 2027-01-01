import { Arrow } from "./Arrow"
import { natureVisuals } from "../../fx/visual/EffectVisualRegistry"
import type { Creature } from "../../creature/Creature"

export class NatureBolt extends Arrow {
    protected override launchSound() {
        return "natureShot" as const
    }
    protected override contactSound() {
        return "natureHit" as const
    }
    constructor(owner: Creature, x = owner.x, y = owner.y) {
        super(owner.scene, x, y, owner, "basic", natureVisuals.bolt)
    }
}
