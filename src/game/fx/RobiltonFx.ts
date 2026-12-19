import type { Game } from "../scenes/Game"
import { FxLifecycle } from "./FxLifecycle"
import { robiltonVisuals } from "./visual/EffectVisualRegistry"

/** One round-owned root per composition. No sprite owns a combat callback. */
export abstract class RobiltonFx {
    protected readonly life: FxLifecycle
    private root?: Phaser.GameObjects.Sprite
    constructor(protected readonly scene: Game) {
        const life = (this.life = new FxLifecycle(scene.events, this.destroy))
        life.start()
        scene.events.once("shutdown", this.destroy)
        life.addDisposer(() => scene.events.off("shutdown", this.destroy))
    }
    protected follow(draw: () => void) {
        draw()
        this.scene.events.on("postupdate", draw)
        this.life.addDisposer(() => this.scene.events.off("postupdate", draw))
    }
    protected part(name: keyof typeof robiltonVisuals, depth: number, play = true) {
        const visual = robiltonVisuals[name]
        const sprite = this.scene.add.sprite(0, 0, visual.textureKey, visual.firstFrame)
        sprite.setDepth(depth)
        const key = visual.createAnimation(sprite)
        if (play) sprite.play(key)
        if (!this.root) {
            this.root = sprite
            this.scene.perRoundFx.add(sprite)
            sprite.once("destroy", () => this.life.release())
        } else this.life.addDisposer(() => sprite.destroy())
        return sprite
    }
    readonly destroy = () => {
        if (this.life.isReleased) return
        this.life.release()
        this.root?.destroy()
    }
}
