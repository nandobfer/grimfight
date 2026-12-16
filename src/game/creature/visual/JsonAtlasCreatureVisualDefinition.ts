import type { Creature } from "../Creature"
import { creatureAnimationKey, ensureCreatureAnimation } from "./CreatureAnimationLibrary"
import { CreatureVisualDefinition } from "./CreatureVisualDefinition"
import {
    assertJsonAtlasAnimationFrames,
    getJsonAtlasClipFrameRate,
    getJsonAtlasImpactFrames,
    parseJsonAtlasAnimationName,
} from "./JsonAtlasAnimation"
import type { JsonAtlasData } from "./JsonAtlasAnimation"
import { rigAtlasPaths, type LegacyVisualLayout } from "./CreatureVisualMigration"
import { versionRuntimeAsset } from "./runtimeAssetUrl"

export interface JsonAtlasCreatureVisualConfig {
    textureKey: string
    texturePath: string
    atlasPath: string
    jsonKey?: string
    initialFrame?: string
    frameRate?: number
    repeat?: number
}

export class JsonAtlasCreatureVisualDefinition extends CreatureVisualDefinition {
    readonly textureKey: string
    override readonly initialFrame?: string

    private readonly texturePath: string
    private readonly atlasPath: string
    private readonly jsonKey: string
    private readonly fallbackFrameRate: number
    private readonly repeat: number

    constructor(config: JsonAtlasCreatureVisualConfig) {
        super()
        this.textureKey = config.textureKey
        this.initialFrame = config.initialFrame
        this.texturePath = versionRuntimeAsset(config.texturePath)
        this.atlasPath = versionRuntimeAsset(config.atlasPath)
        this.jsonKey = config.jsonKey ?? `${config.textureKey}-atlas-data`
        this.fallbackFrameRate = config.frameRate ?? 12
        this.repeat = config.repeat ?? -1
    }

    /**
     * Character rig atlas. `initialFrame` must name a full-size source frame (the exporter writes
     * `idle_down_0`): the Arcade body is sized from the frame the sprite is created with. A character
     * that replaced an LPC sheet (`characters/<name>.png`) reads `characters/<name>-rig.{png,json}`
     * (`rigAtlasPaths`), so the old sheet stays loadable for the reversal.
     */
    static character(name: string, initialFrame?: string, legacy: LegacyVisualLayout = "svg"): JsonAtlasCreatureVisualDefinition {
        return JsonAtlasCreatureVisualDefinition.rigAtlas("character", legacy, name, initialFrame)
    }

    /**
     * Monster rig atlas. Legacy monster sheets are `monsters/<name>.png`, so the atlas is
     * `monsters/<name>-rig.{png,json}` and the old sheet stays loadable for the reversal.
     */
    static monster(name: string, initialFrame?: string): JsonAtlasCreatureVisualDefinition {
        return JsonAtlasCreatureVisualDefinition.rigAtlas("monster", "lpc", name, initialFrame)
    }

    private static rigAtlas(kind: "character" | "monster", legacy: LegacyVisualLayout, name: string, initialFrame?: string): JsonAtlasCreatureVisualDefinition {
        const paths = rigAtlasPaths(kind, legacy, name)
        return new JsonAtlasCreatureVisualDefinition({ textureKey: name, texturePath: paths.texturePath, atlasPath: paths.atlasPath, initialFrame })
    }

    override preload(scene: Phaser.Scene): void {
        scene.load.atlas(this.textureKey, this.texturePath, this.atlasPath)
        scene.load.json(this.jsonKey, this.atlasPath)
    }

    override createAnimations(creature: Creature): void {
        const data = creature.scene.cache.json.get(this.jsonKey) as JsonAtlasData | undefined
        if (!data?.animations) {
            throw new Error(`Atlas animation metadata not found for "${this.textureKey}"`)
        }

        for (const [atlasAnimationName, frameNames] of Object.entries(data.animations)) {
            if (!frameNames?.length) continue

            const { action, direction } = parseJsonAtlasAnimationName(atlasAnimationName)
            assertJsonAtlasAnimationFrames(data, atlasAnimationName, frameNames)

            ensureCreatureAnimation(creature.scene.anims, {
                key: creatureAnimationKey(creature.name, action, direction),
                frames: frameNames.map((frame) => ({ key: this.textureKey, frame })),
                frameRate: getJsonAtlasClipFrameRate(data, atlasAnimationName, this.fallbackFrameRate),
                repeat: this.repeat,
            })
        }

        for (const [action, impactFrame] of getJsonAtlasImpactFrames(data)) {
            creature.setAttackAnimationImpactFrame(action, impactFrame)
        }
    }
}
