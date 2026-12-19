import type { Game } from "../scenes/Game"
import { RobiltonFx } from "./RobiltonFx"
export class RobiltonGravityArrowFx extends RobiltonFx {
    constructor(scene: Game, zone: Phaser.GameObjects.Zone, angle: number, depth: number) {
        super(scene)
        const arrow = this.part("arrow", depth).setRotation(angle)
        this.follow(() => arrow.setPosition(zone.x, zone.y))
    }
}
