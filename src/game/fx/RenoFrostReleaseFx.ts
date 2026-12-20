import type { Game } from "../scenes/Game"
import { iceVisuals } from "./visual/EffectVisualRegistry"
import { RenoFrostFx } from "./RenoFrostFx"

export class RenoFrostReleaseFx extends RenoFrostFx {
    constructor(scene: Game, x: number, y: number, rotation: number, depth: number) {
        super(scene, x, y, iceVisuals.renoRelease)
        this.setRotation(rotation).setDepth(depth)
    }
}
