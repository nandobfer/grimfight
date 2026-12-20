import { it, expect } from "vitest"
import sharp from "sharp"
import { readFileSync } from "node:fs"
it.each(["dark-dungeon", "dark-dungeon-adventure"])("normais no recorte difuso, com inclinação nos dois eixos: %s", async (name) => {
    const path = `public/assets/arenas/${name}`
    const { frames, meta } = JSON.parse(readFileSync(path + ".json", "utf8"))
    const normal = await sharp(path + "-normal.png")
        .raw()
        .toBuffer({ resolveWithObject: true })
    const diffuse = await sharp(path + ".png")
        .raw()
        .toBuffer()
    expect(normal.info.width).toBe(meta.size.w)
    expect(normal.info.height).toBe(meta.size.h)
    for (const key of Object.keys(frames).filter((k) => /^(stone|wall|door|gate)/.test(k))) {
        const { x, y, w, h } = frames[key].frame
        const slopes = new Set<string>()
        let mismatches = 0
        for (let j = y; j < y + h; j++)
            for (let i = x; i < x + w; i++) {
                const p = (j * meta.size.w + i) * 4
                if (diffuse[p + 3] !== normal.data[p + 3]) mismatches++
                if (!normal.data[p + 3]) continue
                for (const c of [0, 1]) {
                    const d = normal.data[p + c] - 128
                    if (Math.abs(d) > 5) slopes.add(`${c}:${Math.sign(d)}`)
                }
            }
        expect(mismatches, key).toBe(0)
        expect(slopes.size, key).toBe(4)
    }
})
