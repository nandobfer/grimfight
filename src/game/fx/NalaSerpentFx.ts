import type { Game } from '../scenes/Game'
import { EventBus } from '../tools/EventBus'
import { FxLifecycle } from './FxLifecycle'
import { NalaSerpentGeometry } from './NalaSerpentGeometry'
import { nalaVisuals } from './visual/EffectVisualRegistry'

/** A single flight owns all six non-physical pieces. Draw the head last. */
export class NalaSerpentFx {
    private readonly lifecycle = new FxLifecycle(EventBus, () => this.destroy())
    private readonly geometry: NalaSerpentGeometry
    private readonly sprites: Phaser.GameObjects.Sprite[] = []
    get head(){return this.sprites[0]}

    constructor(scene: Game, x: number, y: number, angle: number, index: number, depth: number) {
        this.geometry = new NalaSerpentGeometry(x, y, angle, index)
        const last = this.geometry.parts.length - 1
        try {
            for (let i = last; i >= 0; i--) {
                const visual = i === 0 ? nalaVisuals.head : i === last ? nalaVisuals.tail : nalaVisuals.body
                const sprite = scene.add.sprite(x, y, visual.textureKey, visual.firstFrame)
                this.lifecycle.addDisposer(() => sprite.destroy())
                sprite.play(visual.createAnimation(sprite))
                sprite.setDepth(depth + (last - i) * .01)
                if (visual === nalaVisuals.body) sprite.setScale(sprite.scaleX, sprite.scaleY * (1 - .07 * i))
                this.sprites[i] = sprite
            }
        } catch (error) {
            this.destroy()
            throw error
        }
        // The owning Zone already forwards gamestate and scene disposal to destroy().
        this.update(x, y, angle, 0)
    }

    update(x: number, y: number, angle: number, elapsed: number) {
        if (this.lifecycle.isReleased) return
        this.geometry.update(x, y, angle, elapsed)
        for (let i = 0; i < this.sprites.length; i++) {
            const part = this.geometry.parts[i]
            this.sprites[i].setPosition(part.x, part.y).setRotation(part.angle)
        }
    }

    destroy() {
        this.lifecycle.release()
    }
}
