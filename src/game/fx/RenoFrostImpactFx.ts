import type { Game } from "../scenes/Game"
import { iceVisuals } from "./visual/EffectVisualRegistry"
import { RenoFrostFx } from "./RenoFrostFx"

export class RenoFrostImpactFx extends RenoFrostFx {
    constructor(scene: Game, x: number, y: number, depth: number) {
        super(scene, x, y, iceVisuals.renoImpact)
        this.setDepth(depth)
    }

    protected override onRoundEnd(scene: Game) {
        if (!scene.roundFlow.isEnding) return this.destroy()
        const finish = () => this.destroy()
        scene.events.once("render", finish)
        this.life.addDisposer(() => scene.events.off("render", finish))
    }
}
