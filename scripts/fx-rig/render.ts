import sharp from "sharp"
import { compose, validate, type FxRigDefinition } from "./compose.ts"
import { readFile } from "node:fs/promises"
import { packAtlas, packingProblems } from "../fire-atlas/pack.ts"
import { trimRect, cropRgba, frameDedupeKey, blitRgba } from "../fire-atlas/trim.ts"

export async function render(rig: FxRigDefinition) {
    validate(rig)
    const { id, resolution, clip, seed, anchor, orientation } = rig
    const w = rig.width * resolution,
        h = rig.height * resolution
    const unique = new Map<string, { id: string; width: number; height: number; pixels: Uint8Array }>()
    const rows = []
    for (let i = 0; i < clip.count; i++) {
        const rgba = await sharp(Buffer.from(compose(rig, i)))
            .resize(w, h)
            .ensureAlpha()
            .raw()
            .toBuffer()
        const rect = trimRect(rgba, w, h)
        if (rig.symmetricTrim) {
            if (anchor.x !== 0.5 || anchor.y !== 0.5) throw Error(`${id}: symmetric trim requires a centered anchor`)
            // Remove only the transparent margin common to opposite edges.
            rect.x = Math.min(rect.x, w - rect.x - rect.width)
            rect.y = Math.min(rect.y, h - rect.y - rect.height)
            rect.width = w - 2 * rect.x
            rect.height = h - 2 * rect.y
        }
        if (!rect.x || !rect.y || rect.x + rect.width >= w || rect.y + rect.height >= h)
            throw Error(`${id}:${i} empty or clipped: ${JSON.stringify(rect)}`)
        const pixels = cropRgba(rgba, w, rect),
            hash = frameDedupeKey(rect, pixels)
        unique.set(hash, { id: hash, width: rect.width, height: rect.height, pixels })
        rows.push({ name: `${id}-${i}`, rect, hash, rgba })
    }
    const page = packAtlas([...unique.values()], { padding: 2, maxSize: 2048 })
    const problems = packingProblems(page, 2)
    if (problems.length) throw Error(problems.join(";"))
    const raw = { width: page.width, height: page.height, channels: 4 as const }
    const rgba = Buffer.alloc(page.width * page.height * 4)
    for (const p of page.placements) blitRgba(rgba, page.width, unique.get(p.id)!.pixels, p)
    const frames = Object.fromEntries(
        rows.map(({ name, rect, hash }) => {
            const { x, y, width: w1, height: h1 } = page.placements.find((p) => p.id === hash)!
            return [
                name,
                {
                    frame: { x, y, w: w1, h: h1 },
                    sourceSize: { w, h },
                    spriteSourceSize: { x: rect.x, y: rect.y, w: w1, h: h1 },
                    rotated: false,
                    trimmed: true,
                },
            ]
        }),
    )
    const json = {
        frames,
        animations: { play: rows.map((row) => row.name) },
        clips: { play: { ...clip, duration: (clip.count * 1000) / clip.fps } },
        meta: {
            id,
            version: 1,
            seed,
            resolution,
            anchor,
            orientation,
            size: { w: page.width, h: page.height },
            logical: { w: rig.width, h: rig.height },
            uniqueFrames: unique.size,
        },
    }
    return { json, rows, rgba, raw, png: await sharp(rgba, { raw }).png().toBuffer() }
}

export async function checkAtlas(base: string, { json, raw, rgba }: Awaited<ReturnType<typeof render>>) {
    const image = await sharp(base + ".png")
        .raw()
        .toBuffer({ resolveWithObject: true })
    if (
        image.info.width !== raw.width ||
        image.info.height !== raw.height ||
        !image.data.equals(rgba) ||
        (await readFile(base + ".json", "utf8")) !== JSON.stringify(json, null, 2) + "\n"
    )
        throw Error(`Stale atlas ${base}`)
}
