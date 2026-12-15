import { Game } from "../../scenes/Game"
import { Monster } from "./Monster"
import { creatureAnimationKey, ensureCreatureAnimation } from "../visual/CreatureAnimationLibrary"

export class RagnarokMonster extends Monster {
    constructor(scene: Game, texture: string) {
        super(scene, texture)
    }

    override createAnimations() {}

    override extractAnimationsFromSpritesheet(
        key: string,
        startingFrame: number,
        usedFramesPerRow: number,
        totalFramesPerRow: number,
        texture = this.name,
        identifier = this.name,
        yoyo?: boolean
    ): Phaser.Animations.Animation[] {
        const directions = ["down-right", "up-left"]
        let currentFrameCount = startingFrame - 1
        const animations: Phaser.Animations.Animation[] = []
        const manager = this.scene.anims

        for (const duoDirection of directions) {
            const splitedDirections = duoDirection.split("-")
            for (const direction of splitedDirections) {
                const animation = ensureCreatureAnimation(manager, {
                    key: creatureAnimationKey(identifier, key, direction),
                    frames: manager.generateFrameNumbers(texture, { start: currentFrameCount, end: currentFrameCount + usedFramesPerRow - 1 }),
                    frameRate: usedFramesPerRow + 1,
                    repeat: -1,
                    yoyo: yoyo ?? false,
                })
                animations.push(animation)
            }
            currentFrameCount += usedFramesPerRow + totalFramesPerRow - usedFramesPerRow
        }
        return animations
    }

    updateFacingDirection(): void {
        super.updateFacingDirection()

        this.setFlipX(this.facing === "down" || this.facing === "right")
    }
}
