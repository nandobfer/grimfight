import type { Game } from "../scenes/Game"
import { EventBus } from "../tools/EventBus"
import { MANA_ART_RADIUS } from "./ArtifactGeometry"
import { FxLifecycle } from "./FxLifecycle"
import { artifactVisuals } from "./visual/EffectVisualRegistry"

/** A stationary afterimage. The item resolves all hits in the cast itself. */
export class LudensTempestFx {
    constructor(scene: Game, x: number, y: number, radius: number) {
        const visual = artifactVisuals.mana
        const sprite = scene.add.sprite(x, y, visual.textureKey, visual.firstFrame)
        const key = visual.createAnimation(sprite)
        sprite.setScale(sprite.scaleX * radius / MANA_ART_RADIUS).setDepth(1000)
        scene.perRoundFx.add(sprite)
        const end = () => sprite.destroy()
        const life = new FxLifecycle(EventBus, end)
        life.start()
        scene.events.once("shutdown", end)
        life.addDisposer(() => scene.events.off("shutdown", end))
        sprite.once("destroy", () => life.release())
        sprite.once("animationcomplete", end)
        sprite.once("animationstop", end)
        sprite.play(key)
    }
}
