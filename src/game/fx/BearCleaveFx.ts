import type { Direction } from "../creature/Creature"
import { getFandralFlameSlashVisualSweepDistance, type FandralFlameSlashBounds } from "../creature/classes/FandralFlameSlash"
import type { Game } from "../scenes/Game"
import { natureVisuals } from "./visual/EffectVisualRegistry"

/** The attack counter owns this sprite. It has no playback clock or hit callback. */
export class BearCleaveFx {
    readonly sprite: Phaser.GameObjects.Sprite
    private readonly frames: string[]
    private readonly x: number
    private readonly y: number
    private readonly horizontal: boolean
    private readonly sweep: number

    constructor(scene: Game, bounds: FandralFlameSlashBounds, facing: Direction, depth: number) {
        const visual = natureVisuals.cleave
        const sprite = (this.sprite = scene.add.sprite(0, 0, visual.textureKey, visual.firstFrame))
        visual.createAnimation(sprite)
        const { animations, meta } = scene.textures.get(visual.textureKey).customData as {
            animations: { play: string[] }
            meta: { logical: { w: number; h: number }; resolution: number }
        }
        this.frames = animations.play
        this.horizontal = facing === "up" || facing === "down"
        this.x = (bounds.minX + bounds.maxX) / 2
        this.y = (bounds.minY + bounds.maxY) / 2
        const width = bounds.maxX - bounds.minX
        const height = bounds.maxY - bounds.minY
        const sign = facing === "up" || facing === "right" ? 1 : -1
        this.sweep = sign * getFandralFlameSlashVisualSweepDistance(facing, scene.grid?.cellW??64, scene.grid?.cellH??64)
        sprite.setDepth(depth)
        sprite.setRotation({ up: 0, right: Math.PI / 2, down: Math.PI, left: -Math.PI / 2 }[facing])
        sprite.setScale(
            (this.horizontal ? width : height) / (meta.logical.w * meta.resolution),
            (this.horizontal ? height : width) / (meta.logical.h * meta.resolution),
        )
        this.sample(0)
        scene.perRoundFx.add(sprite)
    }

    sample(progress: number) {
        const offset = (2 * progress - 1) * this.sweep
        this.sprite.setPosition(this.x + (this.horizontal ? offset : 0), this.y + (this.horizontal ? 0 : offset))
        this.sprite.setFrame(this.frames[Math.min(this.frames.length - 1, Math.floor(progress * this.frames.length))])
    }
}
