import { expect, it, vi } from "vitest"
import sharp from "sharp"
import { coin, skullPath, heartPath } from "../../src/game/ui/CounterAssets"
import { GoldCoinFx } from "../../src/game/fx/GoldExplosion"

it.each([coin.path, skullPath, heartPath])("centers each frame of %s with transparent margins", async (path) => {
    const strip = sharp(`public/assets/${path}`)
    const count = path === coin.path ? coin.frames : 1
    expect(await strip.metadata()).toMatchObject({ width: coin.size * count, height: coin.size })
    const widths = []
    for (let i = 0; i < count; i++) {
        const frame = await strip
            .clone()
            .extract({ left: i * coin.size, top: 0, width: coin.size, height: coin.size })
            .png()
            .toBuffer()
        const { info } = await sharp(frame).trim().toBuffer({ resolveWithObject: true })
        expect(info.height).toBeLessThan(coin.size)
        expect(Math.abs(info.width - 2 * info.trimOffsetLeft! - coin.size)).toBeLessThan(4)
        widths.push(info.width)
    }
    if (count > 1) expect(Math.min(...widths)).toBeLessThan(Math.max(...widths) / 2)
})

it("shares the spin and cancels pending arrivals when interrupted", () => {
    const remove = vi.fn(),
        destroy: (() => void)[] = [],
        fire: (() => void)[] = []
    const sprite = {
        play: vi.fn().mockReturnThis(),
        setScale: vi.fn().mockReturnThis(),
        setDepth: vi.fn().mockReturnThis(),
        setAlpha: vi.fn().mockReturnThis(),
        once: (_: string, fn: () => void) => destroy.push(fn),
    }
    const create = vi.fn(),
        add = vi.fn(),
        killTweensOf = vi.fn()
    const scene = {
        anims: { exists: () => create.mock.calls.length > 0, create, generateFrameNumbers: vi.fn() },
        add: { sprite: () => sprite },
        cameras: { main: { worldView: { right: 300, top: 0 } } },
        time: {
            delayedCall: (_: number, fn: () => void) => {
                fire.push(fn)
                return { remove }
            },
        },
        tweens: { add, killTweensOf },
    }
    vi.stubGlobal("Phaser", { Math: { FloatBetween: () => 0, Between: () => 1 } })
    vi.stubGlobal("document", { getElementById: () => null })
    try {
        new GoldCoinFx(scene as never).explodeToElement(3, 0, 0, "missing")
        expect(create).toHaveBeenCalledOnce()
        expect(create).toHaveBeenCalledWith(expect.objectContaining({ frameRate: 10, repeat: -1 }))
        expect(scene.anims.generateFrameNumbers).toHaveBeenCalledWith(coin.key, { start: 0, end: 15 })
        expect(sprite.play).toHaveBeenCalledTimes(3)
        expect(add).toHaveBeenCalledTimes(3)
        add.mock.calls[0][0].onComplete()
        add.mock.calls[1][0].onComplete()
        fire[1]()
        expect(add.mock.calls[3][0]).toMatchObject({ x: 284, y: 16, alpha: 0 })
        destroy.forEach((fn) => fn())
        expect(remove).toHaveBeenCalledOnce()
        expect(killTweensOf).toHaveBeenCalledTimes(3)
    } finally {
        vi.unstubAllGlobals()
    }
})
