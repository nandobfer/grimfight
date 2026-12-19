import type { Game } from "../scenes/Game"
import { antonioVisuals } from "./visual/EffectVisualRegistry"

export class AntonioAntlingFx {
    private readonly sprite: Phaser.GameObjects.Sprite

    constructor(scene: Game, x: number, y: number, angle: number, depth: number, index: number) {
        const visual = antonioVisuals.antling
        const sprite = scene.add.sprite(x, y, visual.textureKey, visual.firstFrame)
        this.sprite = sprite
        const key = visual.createAnimation(sprite)
        sprite.setRotation(angle).setDepth(depth)
        sprite.play({ key, startFrame: (index * 3) % scene.anims.get(key).frames.length })
        scene.perRoundFx.add(sprite)
    }

    update(x: number, y: number, angle: number) {
        if (this.sprite.active) this.sprite.setPosition(x, y).setRotation(angle)
    }

    setVisible(visible: boolean) {
        if (this.sprite.active) this.sprite.setVisible(visible)
    }

    destroy() {
        if (this.sprite.scene) this.sprite.destroy()
    }
}
