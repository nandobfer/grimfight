import type { Game } from "../scenes/Game"
import { PaladinAnnouncementFx } from "./PaladinAnnouncementFx"
import { paladinVisuals } from "./visual/EffectVisualRegistry"

export class HolySwordsFx extends PaladinAnnouncementFx {
    constructor(scene: Game, x: number, y: number, scale = 0.5) {
        super(scene, x, y, paladinVisuals.swords.textureKey, scale)
    }
}
