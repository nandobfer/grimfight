import type { Creature } from "../creature/Creature"
import { FxLifecycle } from "./FxLifecycle"
import { slimeVisuals } from "./visual/EffectVisualRegistry"

/** One fixed footprint per half. The split timer belongs entirely to Slime. */
export class SlimeSplitSplashFx {
    static play(owner: Creature, groundY: number): Phaser.GameObjects.Sprite {
        const { scene, x, y, scaleY } = owner
        const visual = slimeVisuals.splitSplash
        const sprite = scene.add.sprite(x, groundY, visual.textureKey, visual.firstFrame)
        const key = visual.createAnimation(sprite)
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
        return sprite
    }
}
