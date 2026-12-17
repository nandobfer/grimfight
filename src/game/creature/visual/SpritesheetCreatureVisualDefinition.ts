import type { Creature } from "../Creature"
import { CreatureVisualDefinition } from "./CreatureVisualDefinition"
import { versionRuntimeAsset } from "./runtimeAssetUrl"
import { legacyAttackSheet, type LegacyAttackSheet } from "./LegacyAttackSheets"
import { extractLpcLoopAnimations } from "../components/CreatureAnimator"
import { SVG_SPRITESHEET_ANIMATIONS, SVG_SPRITESHEET_IMPACT_FRAMES, SVG_SPRITESHEET_TOTAL_FRAMES_PER_ROW } from "./SvgSpritesheetLayout"

export interface SpritesheetCreatureVisualConfig {
    textureKey: string
    path: string
    frameWidth: number
    frameHeight?: number
    startFrame?: number
    endFrame?: number
    initialFrame?: number
    /** Larger attack sheet the creature class plays on top of the LPC rows (`LegacyAttackSheets`). */
    attackSheet?: LegacyAttackSheet
}

export class SpritesheetCreatureVisualDefinition extends CreatureVisualDefinition {
    readonly textureKey: string
    override readonly initialFrame?: number

    private readonly path: string
    private readonly frameConfig: Phaser.Types.Loader.FileTypes.ImageFrameConfig
    private readonly attackSheet?: { key: string; path: string; frameSize: number }

    constructor(config: SpritesheetCreatureVisualConfig) {
        super()
        this.textureKey = config.textureKey
        this.initialFrame = config.initialFrame
        this.path = versionRuntimeAsset(config.path)
        this.frameConfig = {
            frameWidth: config.frameWidth,
            frameHeight: config.frameHeight,
            startFrame: config.startFrame,
            endFrame: config.endFrame,
        }
        if (config.attackSheet) {
            this.attackSheet = { key: config.attackSheet.textureKey, path: versionRuntimeAsset(config.attackSheet.path), frameSize: config.attackSheet.frameSize }
        }
    }

    static character(name: string): SpritesheetCreatureVisualDefinition {
        return new SpritesheetCreatureVisualDefinition({
            textureKey: name,
            path: `spritesheets/characters/${name}.png`,
            frameWidth: 64,
            attackSheet: legacyAttackSheet(name),
        })
    }

    static monster(name: string): SpritesheetCreatureVisualDefinition {
        return new SpritesheetCreatureVisualDefinition({
            textureKey: name,
            path: `spritesheets/monsters/${name}.png`,
            frameWidth: 64,
        })
    }

    override preload(scene: Phaser.Scene): void {
        scene.load.spritesheet(this.textureKey, this.path, this.frameConfig)
        if (this.attackSheet) scene.load.spritesheet(this.attackSheet.key, this.attackSheet.path, { frameWidth: this.attackSheet.frameSize })
    }

    override createAnimations(creature: Creature): void {
        extractLpcLoopAnimations(creature)
        creature.extractAttackingAnimation()
    }
}

const svgSpritesheetTotalFramesPerRow = SVG_SPRITESHEET_TOTAL_FRAMES_PER_ROW
const svgSpritesheetAttacking1ImpactFrame = SVG_SPRITESHEET_IMPACT_FRAMES.attacking1
const svgSpritesheetAttacking2ImpactFrame = SVG_SPRITESHEET_IMPACT_FRAMES.attacking2
const svgSpritesheetAnimations = SVG_SPRITESHEET_ANIMATIONS

export class SvgSpritesheetCreatureVisualDefinition extends SpritesheetCreatureVisualDefinition {
    private readonly createAttackingAlias: boolean

    constructor(textureKey: string, path: string, options: { createAttackingAlias?: boolean } = {}) {
        super({
            textureKey,
            path,
            frameWidth: 64,
            frameHeight: 64,
        })
        this.createAttackingAlias = options.createAttackingAlias ?? false
    }

    static character(name: string): SvgSpritesheetCreatureVisualDefinition {
        return new SvgSpritesheetCreatureVisualDefinition(name, `spritesheets/characters/${name}.svg`)
    }

    static monster(name: string): SvgSpritesheetCreatureVisualDefinition {
        return new SvgSpritesheetCreatureVisualDefinition(name, `spritesheets/monsters/${name}.svg`, { createAttackingAlias: true })
    }

    override createAnimations(creature: Creature): void {
        for (const animation of svgSpritesheetAnimations) {
            creature.extractAnimationsFromSpritesheet(
                animation.key,
                animation.startingFrame,
                animation.usedFramesPerRow,
                svgSpritesheetTotalFramesPerRow,
                this.textureKey,
                creature.name
            )
        }

        creature.setAttackAnimationImpactFrame("attacking1", svgSpritesheetAttacking1ImpactFrame)
        creature.setAttackAnimationImpactFrame("attacking2", svgSpritesheetAttacking2ImpactFrame)

        if (this.createAttackingAlias) {
            creature.extractAnimationsFromSpritesheet(
                "attacking",
                svgSpritesheetAnimations[2].startingFrame,
                svgSpritesheetAnimations[2].usedFramesPerRow,
                svgSpritesheetTotalFramesPerRow,
                this.textureKey,
                creature.name
            )
            creature.setAttackAnimationImpactFrame("attacking", svgSpritesheetAttacking1ImpactFrame)
        }
    }
}
