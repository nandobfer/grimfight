import type { Game } from "../scenes/Game"
import { graphicsProfileOf } from "../systems/Graphics/SceneGraphics"
import { RobiltonFx } from "./RobiltonFx"
export class RobiltonBlackHoleFx extends RobiltonFx {
    private readonly hole: Phaser.GameObjects.Sprite
    private readonly disc: Phaser.GameObjects.Sprite
    private readonly flow: Phaser.GameObjects.Sprite
    private readonly inner: Phaser.GameObjects.Sprite
    constructor(
        scene: Game,
        x: number,
        y: number,
        private readonly radius: number,
        depth: number,
    ) {
        super(scene)
        this.hole = this.part("hole", depth).setPosition(x, y).setAlpha(0.84)
        this.flow = this.part("spiral", depth - 2).setPosition(x, y)
        this.inner = this.part("spiral", depth - 1).setPosition(x, y)
        this.disc = this.part("ring", depth + 1).setPosition(x, y)
        this.sample(0)
    }
    sample(p: number) {
        if (this.life.isReleased) return
        const size = this.radius * (1 - p ** 10),
            quality = graphicsProfileOf(this.scene).particles.quantityScale
        this.flow
            .setScale(size / 56)
            .setRotation(p * 3.7)
            .setAlpha(0.82 - p * 0.35)
        this.inner
            .setVisible(quality > 0.3)
            .setScale(size * 0.011)
            .setRotation(0.6 + p * 6)
            .setAlpha(0.24 * quality)
        this.hole.setScale(size * 0.008)
        this.disc.setScale(size * 0.013).setRotation(-0.36 + 0.14 * Math.sin(p * 5))
    }
}
