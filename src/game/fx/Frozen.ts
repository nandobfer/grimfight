import { Creature } from "../creature/Creature"
import { Game } from "../scenes/Game"
import { FxSprite } from "./FxSprite"
import { iceVisuals } from "./visual/EffectVisualRegistry"

export class Frozen extends FxSprite {
    declare target: Creature
    private readonly atlasScale: number

    constructor(scene: Game, x: number, y: number, target: Creature) {
        super(scene, x, y, iceVisuals.frozen.textureKey, 1, target)
        this.atlasScale = this.scaleX
        this.syncTarget()
        // Arcade and forced moves can finish after preUpdate without emitting move.
        scene.events.on("postupdate", this.syncTarget, this)
        this.lifecycle.addDisposer(() => scene.events.off("postupdate", this.syncTarget, this))

        this.addLightEffect({
            color: 0x66ddff,
            intensity: 1,
            radius: 50,
            duration: 300,
        })

    }

    override followCharacter(target: Creature) {
        this.setPosition(target.x, target.y - 15 * target.scaleY)
        this.light?.setPosition(this.x, this.y)
    }

    private syncTarget() {
        const target = this.target
        this.followCharacter(target)
        // Both rigs use a 64px logical frame. Ignore attack-specific draw margins.
        this.setScale(this.atlasScale * target.scaleX * 1.15, this.atlasScale * target.scaleY * 1.25)
        if (this.depth !== target.depth + 2) this.setDepth(target.depth + 2)
    }

    override onAnimationComplete(): void {}
}
