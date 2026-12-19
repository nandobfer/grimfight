import type { Game } from "../scenes/Game"
import { FxSprite } from "./FxSprite"
import { vaniaVisuals } from "./visual/EffectVisualRegistry"

/** Fixed at the drawn weapon on release. Only the arrow participates in combat. */
export class CrossbowMuzzleFlash extends FxSprite {
    constructor(scene: Game, x: number, y: number, angle: number, depth: number, silver = false) {
        const visual = silver ? vaniaVisuals.silverFlash : vaniaVisuals.flash
        super(scene, x, y, visual.textureKey, 1)
        if (this.body) this.body.enable = false
        this.setRotation(angle).setDepth(depth)
        scene.perRoundFx.add(this)
    }
}
