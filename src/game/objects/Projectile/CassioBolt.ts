import type { Creature } from "../../creature/Creature"
import { configureCassioBolt } from "../../fx/CassioBoltCombatGeometry"
import { cassioVisuals } from "../../fx/visual/EffectVisualRegistry"
import { Arrow } from "./Arrow"

export class CassioBolt extends Arrow {
    constructor(owner: Creature, readonly intendedTarget: Creature) {
        super(owner.scene, owner.x, owner.y, owner, "basic", cassioVisuals.bolt)
        configureCassioBolt(this)
    }

    protected override canHit(enemy: Creature) {
        return enemy === this.intendedTarget && super.canHit(enemy) && enemy.canBeTargeted && !enemy.isInvulnerable
    }
}
