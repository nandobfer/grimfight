import type { Game } from "../scenes/Game"
import type { TitanicHydraCone } from "../systems/Items/TitanicHydraCone"
import { FxLifecycle } from "./FxLifecycle"
import { artifactVisuals } from "./visual/EffectVisualRegistry"

export class TitanicHydraFx {
    constructor(scene: Game, cone: TitanicHydraCone) {
        const visual = artifactVisuals.cone
        const sprite = scene.add.sprite(cone.x, cone.y, visual.textureKey, visual.firstFrame)
        const key = visual.createAnimation(sprite)
        sprite.name = "titanic-hydra"
        sprite.setRotation(cone.angle).setDepth(9000)
        const end = () => sprite.destroy()
        const life = new FxLifecycle(scene.events, end)
        // The finishing bonus can already have emitted idle. The next floor clears
        // perRoundFx and emits idle again before this hit's first render.
        if (scene.state !== "idle") {
            scene.perRoundFx.add(sprite)
            life.start()
        }
        life.setMaxLifetime(scene.time, 500)
        scene.events.once("shutdown", end)
        life.addDisposer(() => scene.events.off("shutdown", end))
        sprite.once("destroy", () => life.release())
        sprite.once("animationcomplete", end)
        sprite.once("animationstop", end)
        sprite.play(key)
    }
}
