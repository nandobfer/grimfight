import type { Game } from "../scenes/Game"
import { FxSprite } from "./FxSprite"
import { rodolfoVisuals } from "./visual/EffectVisualRegistry"

export class RodolfoWaterSplashFx extends FxSprite {
    protected override onLifecycleEnd() {
        if (!this.scene.roundFlow?.isEnding) return super.onLifecycleEnd()
        const events = this.scene.events
        const finish = () => this.cleanup()
        events.once("render", finish)
        this.lifecycle.addDisposer(() => events.off("render", finish))
    }

    constructor(scene: Game, x: number, y: number, radius = 18) {
        super(scene, x, y, rodolfoVisuals.splash.textureKey, 1)
        this.setScale((this.scaleX * radius) / 63).setDepth(1001)
        scene.perRoundFx.add(this)
        const stop = () => this.destroy()
        scene.events.once("shutdown", stop)
        this.lifecycle.addDisposer(() => scene.events.off("shutdown", stop))
    }
}
