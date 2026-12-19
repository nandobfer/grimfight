import { expect, it } from "vitest"
import { effects } from "../../scripts/fx-rig/effects"
import { render } from "../../scripts/fx-rig/render"
import { poisonBubble } from "../../assets-src/fx/poison-bubble/poison-bubble.fx"
import { poisonBubbleTrail } from "../../assets-src/fx/poison-bubble-trail/poison-bubble-trail.fx"
import { poisonBubbleBurst } from "../../assets-src/fx/poison-bubble-burst/poison-bubble-burst.fx"

it.each([poisonBubble, poisonBubbleTrail, poisonBubbleBurst])("renders $id deterministically with transparent margins", async (rig) => {
    expect(effects.filter((e) => e.id === rig.id)).toEqual([rig])
    const { rows, rgba } = await render(rig)
    expect(rgba.equals((await render(rig)).rgba)).toBe(true)
    const w = rig.width * rig.resolution,
        h = rig.height * rig.resolution
    for (const { rect } of rows) {
        expect(rect.width * rect.height).toBeGreaterThan(0)
        expect(Math.min(rect.x, rect.y, w - rect.x - rect.width, h - rect.y - rect.height)).toBeGreaterThan(0)
    }
    if (rig === poisonBubble) {
        expect(rig.clip.loop).toBe(true)
        expect(new Set(rows.map((row) => row.rect.width)).size).toBeGreaterThan(1)
        for (const frame of rows) expect(frame.rgba[((w * h) / 2 + w / 2) * 4 + 3]).toBeLessThan(130)
        const distance = (index: number) => rows[0].rgba.reduce((n, v, i) => n + Math.abs(v - rows[index].rgba[i]), 0)
        expect(distance(rows.length - 1)).toBeLessThan(distance(rows.length / 4))
    } else {
        expect(rig.clip.loop).toBe(false)
        expect((1000 * rig.clip.count) / rig.clip.fps).toBe(rig === poisonBubbleTrail ? 360 : 320)
        const alpha = rows.map((row) => row.rgba.reduce((n, v, i) => n + (i % 4 === 3 ? v : 0), 0))
        expect(alpha.at(-1)!).toBeLessThan(alpha[0])
    }
})
