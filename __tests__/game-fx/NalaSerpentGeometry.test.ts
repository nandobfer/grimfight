import { expect, it, vi } from 'vitest'
import { NalaSerpentGeometry } from '../../src/game/fx/NalaSerpentGeometry'

it.each([0, Math.PI / 4, -Math.PI / 2, Math.PI])('samples distance independently of frame rate at %f', angle => {
    const sample = (steps: number) => {
        const path = new NalaSerpentGeometry(0, 0, angle, 1)
        expect(path.parts).toHaveLength(6)
        for (let i = 1; i <= steps; i++) {
            const d = 128 * i / steps
            path.update(d * Math.cos(angle), d * Math.sin(angle), angle, d * 4)
        }
        return path.parts
    }
    const slow = sample(8), fast = sample(1024)
    fast.forEach((part, i) => {
        expect(part.x).toBeCloseTo(slow[i].x)
        expect(part.y).toBeCloseTo(slow[i].y)
        expect(Number.isFinite(part.angle)).toBe(true)
        if (i) expect(Math.hypot(part.x-fast[i-1].x, part.y-fast[i-1].y)).toBeLessThan(8)
    })
})

it('keeps the tail on the previous leg while the head turns, without random draws', () => {
    const random = vi.spyOn(Math, 'random')
    try {
        const path = new NalaSerpentGeometry(0, 0, 0, 0)
        path.update(50, 0, 0, 100)
        path.update(50, 10, Math.PI/2, 150)
        expect(path.parts[0]).toEqual({ x:50, y:10, angle:Math.PI/2 })
        expect(path.parts[5].x).toBeCloseTo(35)
        expect(Math.abs(path.parts[5].y)).toBeLessThanOrEqual(3)
        const second = new NalaSerpentGeometry(50, 0, 0, 1)
        second.update(50, 10, Math.PI/2, 150)
        expect(second.parts[5].y).not.toBe(path.parts[5].y)
        expect(random).not.toHaveBeenCalled()
    } finally { random.mockRestore() }
})
