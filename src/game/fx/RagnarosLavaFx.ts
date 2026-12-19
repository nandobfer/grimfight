import type { Creature } from "../creature/Creature"
import { ragnarosVisuals } from "./visual/EffectVisualRegistry"

/** Belongs to the unit through idle, combat and revival, including off-group movement. */
export class RagnarosLavaFx {
    private readonly sprite: Phaser.GameObjects.Sprite

    constructor(private readonly owner: Creature) {
        const { scene, x, y } = owner
        const visual = ragnarosVisuals.body
        const sprite = this.sprite = scene.add.sprite(x, y, visual.textureKey, visual.firstFrame)
        sprite.play(visual.createAnimation(sprite))
        this.sync()
        scene.events.on("postupdate", this.sync, this)
        const dispose = () => sprite.destroy()
        owner.once("destroy", dispose)
        scene.events.once("shutdown", dispose)
        sprite.once("destroy", () => {
            owner.off("destroy", dispose)
            scene.events.off("shutdown", dispose)
            scene.events.off("postupdate", this.sync, this)
        })
    }

    private sync() {
        const { owner, sprite } = this
        const visible = owner.active && owner.visible && owner.alpha > 0
        if (visible !== sprite.active) sprite.setActive(visible).setVisible(visible)
        if (!visible) return
        sprite.setPosition(owner.x, owner.y).setAlpha(owner.alpha)
        if (sprite.depth !== owner.depth + 7) sprite.setDepth(owner.depth + 7)
    }
}
