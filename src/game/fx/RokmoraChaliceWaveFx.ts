import type { Creature } from "../creature/Creature"
import { rokmoraVisuals } from "./visual/EffectVisualRegistry"
import { FxLifecycle } from "./FxLifecycle"
import { EventBus } from "../tools/EventBus"

export class RokmoraChaliceWaveFx {
    constructor(owner: Creature) {
        const { scene } = owner
        const visual = rokmoraVisuals.wave
        const sprite = scene.add.sprite(owner.x, owner.y, visual.textureKey, visual.firstFrame)
        visual.createAnimation(sprite)
        const { animations, meta } = scene.textures.get(visual.textureKey).customData as {
            animations: { play: string[] }
            meta: { logical: { w: number }; resolution: number }
        }
        const frames: string[] = animations.play
        const rim = meta.logical.w * meta.resolution * (50 / 120)
        const maxRadius = 165
        sprite
            .setDepth(owner.depth + 4)
            .setScale(10 / rim)
            .setAlpha(0.55)
        scene.perRoundFx.add(sprite)
        const life = new FxLifecycle(EventBus, () => sprite.destroy())
        const end = () => sprite.destroy()
        const tween = scene.tweens.addCounter({
            from: 10,
            to: maxRadius,
            duration: 650,
            ease: "Sine.easeOut",
            onUpdate: (counter) => {
                const radius = counter.getValue() as number
                // Phaser updates the parent tween's progress only after the value callback.
                const progress = counter.data[0].progress
                sprite.setFrame(frames[Math.min(frames.length - 1, Math.floor(progress * frames.length))])
                sprite.setPosition(owner.x, owner.y).setScale(radius / rim)
                sprite.setAlpha(Phaser.Math.Clamp(1 - radius / maxRadius, 0.08, 0.55))
            },
            onComplete: end,
            onStop: () => {
                if (!life.isReleased) end()
            },
        })
        life.start()
        owner.once("died", end)
        owner.once("destroy", end)
        scene.events.once("shutdown", end)
        life.addDisposer(() => {
            owner.off("died", end)
            owner.off("destroy", end)
            scene.events.off("shutdown", end)
            tween.stop()
            scene.tweens.remove(tween)
        })
        sprite.once("destroy", () => life.release())
    }
}
