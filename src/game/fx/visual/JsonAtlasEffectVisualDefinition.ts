import { versionRuntimeAsset } from '../../creature/visual/runtimeAssetUrl'
import { EffectVisualDefinition, type EffectAnimationConfig } from "./EffectVisualDefinition"

interface Atlas {
    meta: { id: string; version: number; resolution: number; anchor: { x: number; y: number } }
    clips: { play: { count: number; fps: number; loop: boolean } }
    animations: { play: string[] }
}
export class JsonAtlasEffectVisualDefinition extends EffectVisualDefinition {
    override readonly authoredTiming = true
    override readonly firstFrame: string
    constructor(
        readonly id: string,
        override readonly textureKey: string,
        readonly purpose: string,
    ) {
        super()
        this.firstFrame = `${id}-0`
    }
    get paths() {
        const base = `particles/rig/${this.id}`
        return [base + '.png', base + '.json'] as const
    }
    override preload(scene: Phaser.Scene) {
        const [png,json] = this.paths
        if (!scene.textures.exists(this.textureKey)) scene.load.atlas(this.textureKey, versionRuntimeAsset(png), versionRuntimeAsset(json))
    }
    atlas(textures: Phaser.Textures.TextureManager) {
        const texture = textures.get(this.textureKey)
        const { meta, clips, animations } = texture.customData as Atlas
        const names = animations.play,
            clip = clips.play
        if (
            meta.version !== 1 ||
            meta.id !== this.id ||
            !(meta.resolution > 0) ||
            ![meta.anchor.x, meta.anchor.y].every((x) => x >= 0 && x <= 1) ||
            !(clip.fps > 0) ||
            names.length !== clip.count ||
            names[0] !== this.firstFrame ||
            names.some((name) => !texture.has(name))
        )
            throw Error(`Invalid FX atlas: ${this.id}`)
        return { meta, names, clip }
    }
    override createAnimation(sprite: Phaser.GameObjects.Sprite, config: EffectAnimationConfig = {}) {
        const { anims, textures } = sprite.scene
        const { meta, names, clip } = this.atlas(textures)
        const key = config.animationKey ?? `rig:${this.textureKey}:${this.purpose}`
        const frameRate = config.frameRate ?? clip.fps,
            repeat = config.repeat ?? (clip.loop ? -1 : 0),
            yoyo = config.yoyo ?? false,
            hideOnComplete = config.hideOnComplete ?? false
        if (config.startFrame !== undefined || config.endFrame !== undefined) throw Error(`Atlas requires a complete clip: ${key}`)
        if (anims.exists(key)) {
            const a = anims.get(key)
            if (
                a.frameRate !== frameRate ||
                a.repeat !== repeat ||
                a.yoyo !== yoyo ||
                !!a.hideOnComplete !== hideOnComplete ||
                a.frames.length !== names.length ||
                a.frames.some((f, i) => f.textureKey !== this.textureKey || f.textureFrame !== names[i])
            )
                throw Error(`Conflicting FX animation: ${key}`)
        } else if (!anims.create({ key, frameRate, repeat, yoyo, hideOnComplete, frames: names.map((frame) => ({ key: this.textureKey, frame })) }))
            throw Error(`Cannot create ${key}`)
        sprite.setOrigin(meta.anchor.x, meta.anchor.y).setScale(1 / meta.resolution)
        return key
    }
}
