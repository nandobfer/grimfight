import { creatureRig } from "./CreatureRigCatalog"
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

    static fromRig(name: string): JsonAtlasCreatureVisualDefinition {
        const { texturePath, atlasPath } = creatureRig(name)
        return new JsonAtlasCreatureVisualDefinition({ textureKey: name, texturePath, atlasPath, initialFrame: "idle_down_0" })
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
        const data=this.registerClips(creature.scene,identifier)
        for (const [action, impactFrame] of getJsonAtlasImpactFrames(data)) {
            creature.setAttackAnimationImpactFrame(action, impactFrame, identifier === creature.name ? undefined : this.textureKey)
        }
        creature.setVisualFeetRow(data.meta?.feet?.y)
    }

    registerClips(scene: Phaser.Scene, identifier=this.textureKey, preparationOnly=false) {
        const data = scene.cache.json.get(this.jsonKey) as JsonAtlasData | undefined
        if (!data?.animations) {
            throw new Error(`Atlas animation metadata not found for "${this.textureKey}"`)
        }

        if (this.initialFrame && !data.frames?.[this.initialFrame]) {
            throw new Error(`Atlas "${this.textureKey}" missing initial frame "${this.initialFrame}"`)
        }

        for (const [atlasAnimationName, frameNames] of Object.entries(data.animations)) {
            if (!frameNames?.length) throw new Error(`Empty atlas animation: ${this.textureKey}/${atlasAnimationName}`)

            const { action, direction } = parseJsonAtlasAnimationName(atlasAnimationName)
            if(preparationOnly && action!=='walking' && (action!=='idle'||direction!=='down')) continue
            assertJsonAtlasAnimationFrames(data, atlasAnimationName, frameNames)

            ensureCreatureAnimation(scene.anims, {
                key: creatureAnimationKey(identifier, action, direction),
                frames: frameNames.map((frame) => ({ key: this.textureKey, frame })),
                frameRate: getJsonAtlasClipFrameRate(data, atlasAnimationName, this.fallbackFrameRate),
                repeat: this.repeat,
            })
        }

        return data
    }
}
