import type { Game } from "../scenes/Game"
import { RobiltonFx } from "./RobiltonFx"
export class RobiltonNeutronExplosionFx extends RobiltonFx {
    constructor(scene: Game, x: number, y: number, radius: number, depth: number) {
        super(scene)
        const flash = this.part("explosion", depth)
            .setPosition(x, y)
            .setScale(radius / 69)
        flash.once("animationcomplete", this.destroy)
        flash.once("animationstop", this.destroy)
    }
}
