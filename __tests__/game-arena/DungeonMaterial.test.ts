import { expect, it } from "vitest"
import sharp from "sharp"
import { createHash } from "node:crypto"
import { stones } from "../../assets-src/arenas/dark-dungeon/stone"

it("authors unique opaque slabs, courses and unlit corners", async () => {
    const { wear, ...blocks } = await stones()
    expect(wear).toBeDefined()
    const hashes = new Set<string>()
    for (const [name, image] of Object.entries(blocks)) {
        const rgba = await sharp(image).ensureAlpha().raw().toBuffer()
        hashes.add(createHash("sha256").update(rgba).digest("hex"))
        expect(
            rgba.some((v, i) => i % 4 === 3 && v !== 255),
            name,
        ).toBe(false)
        if (/^[ns][ew]$/.test(name))
            expect(
                rgba.some((r, i) => i % 4 === 0 && r > rgba[i + 2] + 20),
                name,
            ).toBe(false)
    }
    expect(hashes.size).toBe(20 + 16 + 4)
})
