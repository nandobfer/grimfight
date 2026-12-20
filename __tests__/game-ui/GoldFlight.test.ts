import { expect, it, vi } from 'vitest'
import { GoldCoinFx } from '../../src/game/fx/GoldExplosion'
import type { Game } from '../../src/game/scenes/Game'

it('flies from the reward source to the remeasured HUD center and destroys each arrival', () => {
    let left = 160
    const getBoundingClientRect = () => ({ left, top: 10, width: 20, height: 20 })
    vi.stubGlobal('document', { getElementById: (id: string) => id === 'gold-coin-counter' ? { getBoundingClientRect } : null })
    vi.stubGlobal('Phaser', { Math: { FloatBetween: () => 0, Between: () => 10 } })
    try {
        const destroy = vi.fn()
        const sprite = vi.fn(() => ({
            play: vi.fn().mockReturnThis(), setDepth: vi.fn().mockReturnThis(), setScale: vi.fn().mockReturnThis(),
            setAlpha: vi.fn().mockReturnThis(), once: vi.fn(), destroy,
        }))
        const add = vi.fn(({ onComplete }: { onComplete: () => void }) => onComplete())
        const scene = {
            anims: { exists: () => true }, add: { sprite }, tweens: { add },
            time: { delayedCall: (_: number, callback: () => void) => callback() },
            scale: { transformX: (x: number) => x / 2, transformY: (y: number) => y / 2 },
            cameras: { main: { getWorldPoint: (x: number, y: number) => ({ x: x + 3, y: y + 7 }) } },
        }
        const effect = new GoldCoinFx(scene as unknown as Game)
        effect.explodeToElement(1, 10, 20, 'gold-coin-counter')
        expect(sprite).toHaveBeenCalledWith(60, 20, 'goldcoin')
        expect(add.mock.calls[1][0]).toMatchObject({ x: 88, y: 17 })
        left += 100
        effect.explodeToElement(1, 10, 20, 'gold-coin-counter')
        expect(add.mock.calls[3][0]).toMatchObject({ x: 138, y: 17 })
        expect(destroy).toHaveBeenCalledTimes(2)
    } finally {
        vi.unstubAllGlobals()
    }
})
