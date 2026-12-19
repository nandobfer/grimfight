import { it, expect } from "vitest"
import sharp from "sharp"
import { compose } from "../../scripts/fx-rig/compose.ts"
import { deathSkull } from "../../assets-src/fx/death-skull/death-skull.fx.ts"
import { feralThreat } from "../../assets-src/fx/feral-threat/feral-threat.fx.ts"

it.each([deathSkull, feralThreat])("renders deterministic distinct $id poses with transparent margins", async (rig) => {
    const { width, height, clip } = rig
    const frames: Buffer[] = []
    for (let i = 0; i < clip.count; i++) {
        const svg = compose(rig, i)
        expect(compose(rig, i)).toEqual(svg)
        const alpha = await sharp(Buffer.from(svg)).resize(width, height).extractChannel("alpha").raw().toBuffer()
        expect(alpha.some((a) => a > 16)).toBe(true)
        expect(
            alpha.every((a, j) => {
                const x = j % width,
                    y = Math.floor(j / width)
                if (!x || !y || x === width - 1 || y === height - 1) return a < 8
                if (rig === feralThreat && Math.abs(x - width / 2) < 10 && Math.abs(y - height / 2) < 10) return a < 8
                return true
            }),
        ).toBe(true)
        frames.push(alpha)
    }
    const differences = frames.map((frame, i) => frame.reduce((sum, a, j) => sum + Math.abs(a - frames[(i + 1) % frames.length][j]), 0))
    expect(Math.min(...differences)).toBeGreaterThan(0)
    if (rig === feralThreat) {
        expect(clip.loop).toBe(true)
        expect(differences.at(-1)).toBeLessThan(1.5 * Math.max(...differences.slice(0, -1)))
    } else expect(clip).toMatchObject({ count: 6, fps: 15, loop: false })
})
