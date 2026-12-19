import type { Character } from "../creature/character/Character"
import { EventBus } from "../tools/EventBus"
import { FxLifecycle } from "./FxLifecycle"
import { feralThreatVisual as visual } from "./visual/EffectVisualRegistry"

export class FeralThreatFx {
    static play(owner: Character) {
        const { scene } = owner
        const sprite = scene.add.sprite(owner.x, owner.y, visual.textureKey, visual.firstFrame)
        const key = visual.createAnimation(sprite)
        const resolutionScale = sprite.scaleX
        const follow = () => {
            const scale = Math.max(0.75, Math.abs(owner.scaleX || owner.scale || 1))
            sprite.setPosition(owner.x, owner.y - 18 * scale)
            sprite.setDepth(owner.depth + 3)
            sprite.setScale(resolutionScale * scale)
        }
        const finish = () => sprite.destroy()
        const life = new FxLifecycle(EventBus, finish)
        sprite.once("destroy", () => life.release())
        sprite.once("animationstop", finish)
        scene.events.on("postupdate", follow)
        life.addDisposer(() => scene.events.off("postupdate", follow))
        scene.events.once("shutdown", finish)
        life.addDisposer(() => scene.events.off("shutdown", finish))
        scene.perRoundFx.add(sprite)
        life.start()
        follow()
        sprite.play(key)
        return sprite
    }
}
