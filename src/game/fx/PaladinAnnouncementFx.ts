import type { Game } from "../scenes/Game"
import { FxSprite } from "./FxSprite"
import { acquireDynamicLight } from "../systems/Graphics/SceneGraphics"
import { registerLightResources } from "./FxLifecycle"

export abstract class PaladinAnnouncementFx extends FxSprite {
    protected constructor(scene: Game, x: number, y: number, texture: string, scale: number) {
        super(scene, x, y, texture, 1)
        this.setScale(this.scaleX * scale)
        scene.perRoundFx.add(this)
        const forget = () => { this.light = undefined }
        this.light = acquireDynamicLight(scene, x, y, 20, 0xfff176, 2, forget)
        if (this.light) registerLightResources(this.lifecycle, scene, this.light, undefined, undefined, forget)
    }
}
