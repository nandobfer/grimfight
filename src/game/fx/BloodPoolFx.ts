import type { Game } from "../scenes/Game"
import { physicalImpactVisuals } from "./visual/EffectVisualRegistry"

/** The floor owns the settled image. Only the original fade advances its frames. */
export class BloodPoolFx {
    constructor(scene: Game, x: number, y: number, depth: number) {
        const size = Phaser.Math.FloatBetween(0.3, 0.8)
        const visual = physicalImpactVisuals.pool
        const { names, meta } = visual.atlas(scene.textures)
        const mark = new Phaser.GameObjects.Image(scene, x, y + 10, visual.textureKey, names[0])
        scene.perRoundFx.add(mark, true)
        mark.setOrigin(meta.anchor.x, meta.anchor.y)
        mark.setDepth(depth - 1)
            .setScale(size / meta.resolution)
            .setAlpha(0)
        mark.setRotation(Phaser.Math.FloatBetween(0, 2 * 3.14))
        mark.setPipeline("Light2D")
        mark.state = scene.floor
        let index = 0
        const stop = () => fade.stop()
        const fade = scene.tweens.add({
            targets: mark,
            alpha: 0.95,
            duration: Phaser.Math.FloatBetween(500, 1000),
            ease: "Sine.easeIn",
            onUpdate: (tween) => {
                // Phaser advances the sole property (alpha) before this callback, the tween afterwards.
                const next = Math.min(names.length - 1, Math.floor(tween.data[0].progress * names.length))
                if (next === index) return
                index = next
                mark.setFrame(names[index])
            },
            onComplete: () => {
                mark.setFrame(names[names.length - 1])
                mark.off("destroy", stop)
            },
            onStop: () => mark.off("destroy", stop),
        })
        mark.once("destroy", stop)
    }
}
