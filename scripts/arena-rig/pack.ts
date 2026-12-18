import sharp from "sharp"
import { packAtlas, packingProblems } from "../fire-atlas/pack.ts"
export async function pack(name: string, sources: Record<string, Buffer>) {
    const parts = await Promise.all(
        Object.entries(sources).map(async ([id, input]) => {
            const { width, height } = await sharp(input).metadata()
            return { id, width, height }
        }),
    )
    const page = packAtlas(parts, { padding: 2, maxSize: 2048 })
    if (packingProblems(page, 2).length) throw Error("Invalid arena page")
    const { width, height, placements } = page
    const frames = Object.fromEntries(
        placements.map(({ id, x, y, width: w, height: h }) => [
            id,
            { frame: { x, y, w, h }, rotated: false, trimmed: false, sourceSize: { w, h }, spriteSourceSize: { x: 0, y: 0, w, h } },
        ]),
    )
    const png = await sharp({ create: { width, height, channels: 4, background: "#00000000" } })
        .composite(placements.map((p) => ({ input: sources[p.id], left: p.x, top: p.y })))
        .png()
        .toBuffer()
    return { png, json: JSON.stringify({ frames, meta: { image: name + ".png", size: { w: width, h: height } } }, null, 2) + "\n", width, height }
}
