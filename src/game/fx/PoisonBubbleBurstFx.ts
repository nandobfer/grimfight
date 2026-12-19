import type { Game } from "../scenes/Game"
import { EventBus } from "../tools/EventBus"
import { FxLifecycle } from "./FxLifecycle"
import { poisonVisuals } from "./visual/EffectVisualRegistry"

/** A contact can finish the round synchronously via Bramble Vest. */
export class PoisonBubbleBurstFx {
    constructor(scene: Game, x: number, y: number) {
        const visual = poisonVisuals.burst
        const sprite = scene.add.sprite(x, y, visual.textureKey, visual.firstFrame)
        const finish = () => sprite.destroy()
        const lifetime = new FxLifecycle(EventBus, () => {
            if (scene.roundFlow?.isEnding !== true) return finish()
            scene.events.once("render", finish)
            lifetime.addDisposer(() => scene.events.off("render", finish))
        })
        sprite.setDepth(10000)
        scene.perRoundFx.add(sprite)
        sprite.once("destroy", () => lifetime.release())
        scene.events.once("shutdown", finish)
        lifetime.addDisposer(() => scene.events.off("shutdown", finish))
        lifetime.start()
        sprite.once("animationcomplete", finish)
        sprite.once("animationstop", finish)
        sprite.play(visual.createAnimation(sprite))
    }
}
