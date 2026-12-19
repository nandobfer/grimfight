import type { Game } from "../scenes/Game"
import type { RagnarosLavaPoint } from "../creature/classes/RagnarosLavaRetaliation"
import { EventBus } from "../tools/EventBus"
import { FxLifecycle } from "./FxLifecycle"
import { ragnarosVisuals } from "./visual/EffectVisualRegistry"

/** A single snapshot of the resolved sector. The atlas is authored in world pixels. */
export class RagnarosLavaConeFx {
    constructor(scene: Game, origin: RagnarosLavaPoint, angle: number, depth: number) {
        const visual = ragnarosVisuals.cone
        const sprite = scene.add.sprite(origin.x, origin.y, visual.textureKey, visual.firstFrame)
        const key = visual.createAnimation(sprite)
        sprite.setDepth(depth).setRotation(angle)
        scene.perRoundFx.add(sprite)
        const end = () => sprite.destroy()
        const lifecycle = new FxLifecycle(EventBus, end)
        lifecycle.start()
        scene.events.once("shutdown", end)
        lifecycle.addDisposer(() => scene.events.off("shutdown", end))
        sprite.once("destroy", () => lifecycle.release())
        sprite.once("animationcomplete", end)
        sprite.once("animationstop", end)
        sprite.play(key)
    }
}
