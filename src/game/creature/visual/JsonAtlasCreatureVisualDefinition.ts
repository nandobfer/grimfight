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
import { versionRuntimeAsset } from "./runtimeAssetUrl"
import { rigAtlasPaths, type RigAtlasMigration } from "./CreatureVisualMigration"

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
     * `initialFrame` must name a full-size source frame (the exporter writes `idle_down_0`):
     * the Arcade body is sized from the frame the sprite is created with.
     */
    static character(name: string, initialFrame?: string): JsonAtlasCreatureVisualDefinition {
        return this.fromMigration({ name, kind: "character", legacy: "svg" }, initialFrame)
    }

    /**
     * Monster rig atlas. Legacy monster sheets are `monsters/<name>.png`, so the atlas is
     * `monsters/<name>-rig.{png,json}` and the old sheet stays loadable for the reversal.
     */
    static monster(name: string, initialFrame?: string): JsonAtlasCreatureVisualDefinition {
        return this.fromMigration({ name, kind: "monster", legacy: "lpc" }, initialFrame)
    }

    /**
     * Rig atlas of a creature in `RIG_ATLAS_MIGRATIONS` (or of one of its forms, as an entry from
     * `rigAtlasTextures`), at the paths the exporter wrote (`rigAtlasPaths`), keyed by its name like
     * its legacy visual.
     */
    static fromMigration(migration: RigAtlasMigration, initialFrame?: string): JsonAtlasCreatureVisualDefinition {
        const paths = rigAtlasPaths(migration)
        return new JsonAtlasCreatureVisualDefinition({
            textureKey: migration.name,
            texturePath: paths.texturePath,
            atlasPath: paths.atlasPath,
            initialFrame,
        })
    }

    override preload(scene: Phaser.Scene): void {
        scene.load.atlas(this.textureKey, this.texturePath, this.atlasPath)
        scene.load.json(this.jsonKey, this.atlasPath)
    }

    /**
     * `identifier` prefixes the animation keys: the creature name for its own visual, the form key for
     * a form texture (`druid_bear-idle-down`). A form's impact frames are scoped to its texture, so
     * they never replace the ones of the creature's main visual.
     */
    override createAnimations(creature: Creature, identifier: string = creature.name): void {
        const data = creature.scene.cache.json.get(this.jsonKey) as JsonAtlasData | undefined
        if (!data?.animations) {
            throw new Error(`Atlas animation metadata not found for "${this.textureKey}"`)
        }

        for (const [atlasAnimationName, frameNames] of Object.entries(data.animations)) {
            if (!frameNames?.length) continue

            const { action, direction } = parseJsonAtlasAnimationName(atlasAnimationName)
            assertJsonAtlasAnimationFrames(data, atlasAnimationName, frameNames)

            ensureCreatureAnimation(creature.scene.anims, {
                key: creatureAnimationKey(identifier, action, direction),
                frames: frameNames.map((frame) => ({ key: this.textureKey, frame })),
                frameRate: getJsonAtlasClipFrameRate(data, atlasAnimationName, this.fallbackFrameRate),
                repeat: this.repeat,
            })
        }

        for (const [action, impactFrame] of getJsonAtlasImpactFrames(data)) {
            creature.setAttackAnimationImpactFrame(action, impactFrame, identifier === creature.name ? undefined : this.textureKey)
        }
        // Lets visual scale changes (the skeleton's Slam) keep the feet on the ground line.
        creature.setVisualFeetRow(data.meta?.feet?.y)
    }
}
