import { it, expect } from "vitest"
import sharp from "sharp"
import { createHash } from "node:crypto"
import atlas from "../../public/assets/arenas/dark-dungeon-adventure.json"

it("valida recortes, margens e arte das folhas e encaixes", async () => {
    const png = sharp("public/assets/arenas/dark-dungeon-adventure.png")
    const { width, height } = await png.metadata()
    expect(Math.max(width!, height!)).toBeLessThanOrEqual(2048)
    const hashes = new Set<string>()
    const cuts = Object.values(atlas.frames).map((f) => f.frame)
    for (const [name, { frame: r }] of Object.entries(atlas.frames)) {
        for (const b of cuts) if (r !== b) expect(r.x + r.w < b.x || b.x + b.w < r.x || r.y + r.h < b.y || b.y + b.h < r.y).toBe(true)
        const vertical = name.endsWith("v")
        const length = name.startsWith("gate") ? 384 : name.startsWith("door") ? 256 : 128
        expect([r.w, r.h]).toEqual(vertical ? [128, length] : [length, 128])
        const pixels = await png.clone().extract({ left: r.x, top: r.y, width: r.w, height: r.h }).ensureAlpha().raw().toBuffer()
        const hash = createHash("sha256").update(pixels).digest("hex")
        expect(hashes.has(hash), name).toBe(false)
        hashes.add(hash)
        expect(
            pixels.some((v, i) => i % 4 === 3 && v > 0),
            name,
        ).toBe(true)
        if (length > 128) {
            expect(
                pixels.some((v, i) => i % 4 === 3 && !v),
                name,
            ).toBe(!name.includes("0"))
            const alpha = pixels[((r.h / 2) * r.w + r.w / 2) * 4 + 3]
            if (name.includes("5")) expect(alpha).toBe(0)
            if (name.includes("0")) expect(alpha).toBe(255)
        }
    }
})
