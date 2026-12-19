import type { Creature } from "../creature/Creature"
import { FxLifecycle } from "./FxLifecycle"
import { slimeVisuals } from "./visual/EffectVisualRegistry"

/** One fixed footprint per half. The split timer belongs entirely to Slime. */
export class SlimeSplitSplashFx {
    static play(owner: Creature, groundY: number): Phaser.GameObjects.Sprite | undefined {
        const visual = slimeVisuals.splitSplash
        let sprite: Phaser.GameObjects.Sprite | undefined
        try {
            sprite = owner.scene.add.sprite(owner.x, groundY, visual.textureKey, visual.firstFrame)
            this.start(owner, sprite)
            return sprite
        } catch {
            // A missing or invalid atlas must never interrupt either half's split timer.
            sprite?.destroy()
            return undefined
        }
    }

    private static start(owner: Creature, sprite: Phaser.GameObjects.Sprite) {
        const { scene, x, y, scaleY } = owner
        const key = slimeVisuals.splitSplash.createAnimation(sprite)
        // A newly teleported clone hasn't run Creature.updateDepth yet.
        const row = scene.grid.worldToCell(x, y)?.row ?? owner.depth
        sprite.setDepth(row - 0.25)
        sprite.setScale(sprite.scaleX * scaleY)
        const finish = () => sprite.destroy()
        const life = new FxLifecycle(scene.events, finish)
        sprite.once("destroy", () => life.release())
        sprite.once("animationcomplete", finish)
        sprite.once("animationstop", finish)
        owner.once("died", finish)
        life.addDisposer(() => owner.off("died", finish))
        scene.events.once("shutdown", finish)
        life.addDisposer(() => scene.events.off("shutdown", finish))
        scene.perRoundFx.add(sprite)
        life.start()
        sprite.play(key)
    }
}
