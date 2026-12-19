import type { Game } from "../scenes/Game"
import { rokmoraVisuals } from "./visual/EffectVisualRegistry"

/** The anchor is the bright core. The tail extends behind the Zone. */
export class RokmoraStarFlightFx {
    private readonly sprite: Phaser.GameObjects.Sprite

    constructor(scene: Game, x: number, y: number, angle: number, size: number, depth: number) {
        const visual = rokmoraVisuals.flight
        const sprite = (this.sprite = scene.add.sprite(x, y, visual.textureKey, visual.firstFrame))
        sprite.play(visual.createAnimation(sprite))
        sprite
            .setDepth(depth)
            .setRotation(angle)
            .setScale((sprite.scaleX * size) / 6)
    }

    follow(zone: Phaser.GameObjects.Zone) {
        if (this.sprite.active) this.sprite.setPosition(zone.x, zone.y)
    }

    destroy() {
        this.sprite.destroy()
    }
}
