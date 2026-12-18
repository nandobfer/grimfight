import { FakeScene, FakeSprite } from "./fakePhaser"
import { FakeAnimationManager } from "./fakeAnimationManager"
import { fxTextures } from "./fxTextures"

export function installChainScene(scene: FakeScene) {
    const pulses: FakeSprite[] = []
    const lines: number[][] = []
    const graphic = Object.assign(new FakeSprite(scene), {
        setBlendMode() {
            return this
        },
        clear() {
            lines.length = 0
        },
        beginPath() {},
        lineStyle() {},
        strokePath() {},
        moveTo(x: number, y: number) {
            lines.push([x, y])
        },
        lineTo(x: number, y: number) {
            lines.at(-1)!.push(x, y)
        },
    })
    Object.assign(scene, { textures: fxTextures, anims: new FakeAnimationManager() })
    Object.assign(scene.add, {
        graphics: () => graphic,
        sprite: (x: number, y: number, key: string) => {
            const pulse = Object.assign(new FakeSprite(scene, x, y, key), {
                setBlendMode() {
                    return this
                },
            })
            pulses.push(pulse)
            return pulse
        },
    })
    Object.assign(scene.tweens, { addCounter: scene.tweens.add.bind(scene.tweens) })
    return { graphic, pulses, lines, counter: () => scene.tweens.getTweens().find((t) => t.config.onUpdate && t.config.to === 1)!.config }
}
