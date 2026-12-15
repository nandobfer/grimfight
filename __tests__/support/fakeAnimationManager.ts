/**
 * Game-wide animation manager double: stores shared animations by key the way
 * `Phaser.Animations.AnimationManager` does and counts how many definitions were created.
 */

export interface FakeAnimationFrame {
    textureKey: string
    textureFrame: string | number
}

export interface FakeAnimation {
    key: string
    frames: FakeAnimationFrame[]
    frameRate: number
    repeat: number
    yoyo: boolean
}

interface FrameConfig {
    key?: string
    frame?: string | number
}

interface AnimationConfig {
    key?: string
    frames?: FrameConfig[] | string
    frameRate?: number
    repeat?: number
    yoyo?: boolean
}

export class FakeAnimationManager {
    readonly animations = new Map<string, FakeAnimation>()
    createCalls = 0

    exists(key: string): boolean {
        return this.animations.has(key)
    }

    get(key: string): FakeAnimation {
        return this.animations.get(key) as FakeAnimation
    }

    create(config: AnimationConfig): FakeAnimation | false {
        if (!config.key || this.animations.has(config.key)) return false
        this.createCalls++
        const frames = Array.isArray(config.frames) ? config.frames : []
        const animation: FakeAnimation = {
            key: config.key,
            frames: frames.map((frame) => ({ textureKey: frame.key ?? "", textureFrame: frame.frame ?? 0 })),
            frameRate: config.frameRate ?? 24,
            repeat: config.repeat ?? 0,
            yoyo: config.yoyo ?? false,
        }
        this.animations.set(config.key, animation)
        return animation
    }

    remove(key: string): void {
        this.animations.delete(key)
    }

    generateFrameNumbers(key: string, config: { start?: number; end?: number } = {}): FrameConfig[] {
        const start = config.start ?? 0
        const end = config.end ?? start
        return Array.from({ length: end - start + 1 }, (_, index) => ({ key, frame: start + index }))
    }
}
