import type { Game } from "../scenes/Game"
import { EventBus } from "../tools/EventBus"
import { FxLifecycle } from "./FxLifecycle"
import { ednoVisuals } from "./visual/EffectVisualRegistry"

/** The zone owns these non-physical loops. Animation playback follows the scene speed. */
export class EdnoSpectralShieldFx {
    private readonly life = new FxLifecycle(EventBus, () => this.destroy())

    constructor(scene: Game, centers: readonly { x: number; y: number }[], angle: number, depth: number) {
        const visual = ednoVisuals.shield
        try {
            centers.forEach(({ x, y }, i) => {
                const part = scene.add.sprite(x, y, visual.textureKey, visual.firstFrame)
                if(scene.usesBoard===false)scene.perRoundFx.add(part)
                this.life.addDisposer(() => part.destroy())
                const key = visual.createAnimation(part)
                const count = scene.anims.get(key).frames.length
                part.setDepth(depth + i * 0.01)
                    .setRotation(angle)
                    .setAlpha(i === centers.length - 1 ? 1 : 0.79)
                part.play({ key, startFrame: Math.floor((i * count) / centers.length) })
            })
        } catch (error) {
            this.destroy()
            throw error
        }
    }

    destroy() {
        this.life.release()
    }
}
