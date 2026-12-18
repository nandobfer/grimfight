import type { Creature, Direction } from "../Creature"
import { creatureAnimationKey, ensureCreatureAnimation } from "./CreatureAnimationLibrary"
import { CreatureVisualDefinition } from "./CreatureVisualDefinition"
import { proceduralCreatureAnimations, proceduralCreatureDirections, proceduralCreatureAttacking1ImpactFrame, proceduralCreatureAttacking2ImpactFrame, type ProceduralCreatureAction } from "./ProceduralCreatureLayout"
export type { ProceduralCreatureAction } from "./ProceduralCreatureLayout"

export interface ProceduralCreatureFrameContext {
    scene: Phaser.Scene
    graphics: Phaser.GameObjects.Graphics
    textureKey: string
    action: ProceduralCreatureAction
    direction: Direction
    frame: number
    frameCount: number
    width: number
    height: number
}

export type ProceduralCreatureFramePainter = (context: ProceduralCreatureFrameContext) => void

export interface ProceduralCreatureVisualConfig {
    textureKey: string
    frameWidth?: number
    frameHeight?: number
    frameRate?: number
    drawFrame: ProceduralCreatureFramePainter
}

export class ProceduralCreatureVisualDefinition extends CreatureVisualDefinition {
    readonly textureKey: string
    override readonly initialFrame?: number

    private readonly baseTextureKey: string
    private readonly frameWidth: number
    private readonly frameHeight: number
    private readonly frameRate?: number
    private readonly drawFrame: ProceduralCreatureFramePainter

    constructor(config: ProceduralCreatureVisualConfig) {
        super()
        this.baseTextureKey = config.textureKey
        this.textureKey = this.getFrameTextureKey("idle", "down", 0)
        this.initialFrame = undefined
        this.frameWidth = config.frameWidth ?? 64
        this.frameHeight = config.frameHeight ?? 64
        this.frameRate = config.frameRate
        this.drawFrame = config.drawFrame
    }

    override preload(scene: Phaser.Scene): void {
        const graphics = scene.add.graphics()

        try {
            for (const animation of proceduralCreatureAnimations) {
                for (const direction of proceduralCreatureDirections) {
                    for (let frame = 0; frame < animation.frameCount; frame++) {
                        const textureKey = this.getFrameTextureKey(animation.key, direction, frame)
                        if (scene.textures.exists(textureKey)) continue

                        graphics.clear()
                        this.drawFrame({
                            scene,
                            graphics,
                            textureKey,
                            action: animation.key,
                            direction,
                            frame,
                            frameCount: animation.frameCount,
                            width: this.frameWidth,
                            height: this.frameHeight,
                        })
                        graphics.generateTexture(textureKey, this.frameWidth, this.frameHeight)
                    }
                }
            }
        } finally {
            graphics.destroy()
        }
    }

    override createAnimations(creature: Creature): void {
        // Shared by every copy (including split clones): registered once per action and direction.
        this.registerAnimations(creature.scene, creature.name)
        creature.setAttackAnimationImpactFrame("attacking1", proceduralCreatureAttacking1ImpactFrame)
        creature.setAttackAnimationImpactFrame("attacking2", proceduralCreatureAttacking2ImpactFrame)
    }

    registerAnimations(scene: Phaser.Scene, identifier: string, rate = (_action: ProceduralCreatureAction, count: number) => this.frameRate ?? count + 1): void {
        for (const animation of proceduralCreatureAnimations) {
            for (const direction of proceduralCreatureDirections) {
                ensureCreatureAnimation(scene.anims, {
                    key: creatureAnimationKey(identifier, animation.key, direction),
                    frames: Array.from({ length: animation.frameCount }, (_, frame) => ({
                        key: this.getFrameTextureKey(animation.key, direction, frame),
                    })),
                    frameRate: rate(animation.key, animation.frameCount),
                    repeat: -1,
                })
            }
        }

    }

    private getFrameTextureKey(action: ProceduralCreatureAction, direction: Direction, frame: number): string {
        return `${this.baseTextureKey}-${action}-${direction}-${frame}`
    }
}
