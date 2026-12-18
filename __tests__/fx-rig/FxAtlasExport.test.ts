import { it, expect } from "vitest"
import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import sharp from "sharp"
import { render, checkAtlas } from "../../scripts/fx-rig/render"
import { effects } from "../../scripts/fx-rig/effects"

const still = { ...effects[0], clip: { ...effects[0].clip, count: 2 }, layers: [{ id: "point", draw: () => '<circle r="3" fill="white"/>' }] }
it("packs repeated frames once and checks pixels rather than compression", async () => {
    const dir = await mkdtemp(join(tmpdir(), "grimfight-fx-")),
        base = join(dir, "sample")
    try {
        const atlas = await render(still)
        expect(atlas.json.meta.uniqueFrames).toBe(1)
        expect(atlas.json.animations.play).toHaveLength(2)
        await expect(checkAtlas(base, atlas)).rejects.toThrow()
        await sharp(atlas.png)
            .png({ compressionLevel: 0 })
            .toFile(base + ".png")
        await writeFile(base + ".json", "{}")
        await expect(checkAtlas(base, atlas)).rejects.toThrow(/Stale/)
        await writeFile(base + ".json", JSON.stringify(atlas.json, null, 2) + "\n")
        await checkAtlas(base, atlas)
        await sharp(atlas.png)
            .negate()
            .toFile(base + ".png")
        await expect(checkAtlas(base, atlas)).rejects.toThrow(/Stale/)
    } finally {
        await rm(dir, { recursive: true, force: true })
    }
})
it.each(["", '<circle r="100"/>', '<circle fill="url(#missing)" r="1"/>'])("rejects empty, clipped and unresolved art: %s", async (svg) => {
    await expect(render({ ...still, layers: [{ id: "bad", draw: () => svg }] })).rejects.toThrow()
})
