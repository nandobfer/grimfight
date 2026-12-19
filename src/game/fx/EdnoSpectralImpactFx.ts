import type { Game } from "../scenes/Game"
import { EventBus } from "../tools/EventBus"
import { FxLifecycle } from "./FxLifecycle"
import { ednoVisuals } from "./visual/EffectVisualRegistry"

/** May finish after the aegis expires, but never crosses the round boundary. */
export class EdnoSpectralImpactFx {
    constructor(scene: Game, point: { x: number; y: number; angle: number }, depth: number) {
        const visual = ednoVisuals.impact
        const sprite = scene.add.sprite(point.x, point.y, visual.textureKey, visual.firstFrame)
        const end = () => sprite.destroy()
        const life = new FxLifecycle(EventBus, end)
        sprite.once("destroy", () => life.release())
        try {
            life.start()
            scene.perRoundFx.add(sprite)
            sprite.once("animationcomplete", end).once("animationstop", end)
            sprite.setDepth(depth).setRotation(point.angle).play(visual.createAnimation(sprite))
        } catch (error) {
            end()
            throw error
        }
    }
}
