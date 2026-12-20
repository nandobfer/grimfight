import Phaser from "phaser"
import type { Game } from "../scenes/Game"
import { FxLifecycle } from "./FxLifecycle"
import type { JsonAtlasEffectVisualDefinition } from "./visual/JsonAtlasEffectVisualDefinition"

/** Non-physical layers of Frozen Fingers. Only the flying IceShard has a body. */
export abstract class RenoFrostFx extends Phaser.GameObjects.Sprite {
    protected readonly life: FxLifecycle

    constructor(scene: Game, x: number, y: number, visual: JsonAtlasEffectVisualDefinition) {
        super(scene, x, y, visual.textureKey, visual.firstFrame)
        const finish = () => this.destroy()
        this.life = new FxLifecycle(scene.events, () => this.onRoundEnd(scene))
        this.once("destroy", () => this.life.release())
        scene.events.once("shutdown", finish)
        this.life.addDisposer(() => scene.events.off("shutdown", finish))
        scene.add.existing(this)
        scene.perRoundFx.add(this)
        this.once("animationcomplete", finish)
        this.once("animationstop", finish)
        this.life.start()
        this.play(visual.createAnimation(this))
    }

    protected onRoundEnd(_scene: Game) {
        this.destroy()
    }
}
