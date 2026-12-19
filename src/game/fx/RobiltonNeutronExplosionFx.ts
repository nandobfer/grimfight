import type { Game } from "../scenes/Game"
import { RobiltonFx } from "./RobiltonFx"
export class RobiltonNeutronExplosionFx extends RobiltonFx {
    constructor(scene: Game, x: number, y: number, radius: number, depth: number) {
        super(scene)
        const finalHit = scene.roundFlow.isEnding
        const flash = this.part("explosion", depth, !finalHit)
            .setPosition(x, y)
            .setScale(radius / 69)
        if (finalHit) {
            // A lethal hit has already entered idle. Keep frame zero through the round sweep.
            scene.perRoundFx.remove(flash)
            scene.events.once("render", this.destroy)
            this.life.addDisposer(() => scene.events.off("render", this.destroy))
            return
        }
        flash.once("animationcomplete", this.destroy)
        flash.once("animationstop", this.destroy)
    }
}
