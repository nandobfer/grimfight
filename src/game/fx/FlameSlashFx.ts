import type { Direction } from "../creature/Creature"
import { FANDRAL_FLAME_SLASH_IMPACT_PROGRESS as contact, getFandralFlameSlashVisualSweepDistance, type FandralFlameSlashBounds } from "../creature/classes/FandralFlameSlash"
import type { Game } from "../scenes/Game"
import { fireVisuals } from "./visual/EffectVisualRegistry"

/** The cast owns the clock. Keep the flash visible even when one update skips several frames. */
export class FlameSlashFx {
    readonly sprite: Phaser.GameObjects.Sprite
    private readonly frames: string[]
    private readonly flash: number
    private readonly x: number
    private readonly y: number
    private readonly dx: number
    private readonly dy: number
    private previous = 0

    constructor(scene: Game, bounds: FandralFlameSlashBounds, facing: Direction, depth: number) {
        const visual = fireVisuals.flameSlash
        const sprite = this.sprite = scene.add.sprite(0, 0, visual.textureKey, visual.firstFrame)
        visual.createAnimation(sprite)
        const { animations, clips, meta } = scene.textures.get(visual.textureKey).customData as {
            animations: { play: string[] }
            clips: { play: { phases: [string, number][] } }
            meta: { logical: { w: number; h: number }; resolution: number }
        }
        this.frames = animations.play
        const phase = clips.play.phases.find(([name]) => name === "contact")!
        this.flash = Math.ceil(phase[1] * this.frames.length)
        const horizontal = facing === "up" || facing === "down"
        const width = bounds.maxX - bounds.minX
        const height = bounds.maxY - bounds.minY
        this.x = (bounds.minX + bounds.maxX) / 2
        this.y = (bounds.minY + bounds.maxY) / 2
        const distance = getFandralFlameSlashVisualSweepDistance(facing, scene.grid?.cellW??64, scene.grid?.cellH??64)
        this.dx = horizontal ? (facing === "up" ? distance : -distance) : 0
        this.dy = horizontal ? 0 : (facing === "right" ? distance : -distance)
        sprite.setDepth(depth)
        sprite.setRotation({ up: 0, right: Math.PI / 2, down: Math.PI, left: -Math.PI / 2 }[facing])
        sprite.setScale(
            (horizontal ? width : height) / (meta.logical.w * meta.resolution),
            (horizontal ? height : width) / (meta.logical.h * meta.resolution),
        )
        this.sample(0)
        scene.perRoundFx.add(sprite)
    }

    destroyAfterRender() {
        const { events } = this.sprite.scene
        const finish = () => this.sprite.destroy()
        events.once("render", finish)
        events.once("shutdown", finish)
        events.once("gamestate", finish)
        this.sprite.once("destroy", () => {
            events.off("render", finish)
            events.off("shutdown", finish)
            events.off("gamestate", finish)
        })
    }

    sample(progress: number) {
        const offset = 2 * progress - 1
        this.sprite.setPosition(this.x + offset * this.dx, this.y + offset * this.dy)
        const index = progress < contact ? Math.floor(progress / contact * this.flash)
            : this.previous < contact ? this.flash
            : this.flash + Math.floor((progress - contact) / (1 - contact) * (this.frames.length - this.flash))
        this.sprite.setFrame(this.frames[Math.min(index, this.frames.length - 1)])
        this.previous = progress
    }
}
