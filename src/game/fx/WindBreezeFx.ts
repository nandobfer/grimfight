import type { Game } from "../scenes/Game"
import { KiBurst } from "./KiBurst"
import { chichiVisuals } from "./visual/EffectVisualRegistry"

export class WindBreeze extends KiBurst {
    constructor(scene: Game, x: number, y: number) {
        super(scene, x, y - 16, chichiVisuals.breeze.textureKey)
    }
}
