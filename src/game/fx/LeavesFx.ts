import type { Game } from "../scenes/Game"
import { KiBurst } from "./KiBurst"
import { chichiVisuals } from "./visual/EffectVisualRegistry"

export class LeavesFx extends KiBurst {
    constructor(scene: Game, x: number, y: number, phase: "arrival" | "departure") {
        super(scene, x, y - 18, chichiVisuals[phase].textureKey)
    }
}
