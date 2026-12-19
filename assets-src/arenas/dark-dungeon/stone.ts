import sharp from "sharp"
import { svg, repeat } from "../shared/art.ts"

export const painting = "public/assets/dark_arena_2.png"
const crop = (left: number, top: number, width: number, height: number) => sharp(painting).extract({ left, top, width, height })

// The source painting already has orange light in its four corner blocks. Recover the
// stone shading from the blue channel, which picks up the least light from the flame.
async function unlitCorner(section: sharp.Sharp) {
    const { data, info } = await section.ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    for (let i = 0; i < data.length; i += 4) {
        const blue = data[i + 2]
        if (data[i] <= blue) continue
        const stone = Math.min(blue, 18)
        data[i] = Math.round(stone * 0.8)
        data[i + 1] = Math.round(stone * 0.9)
        data[i + 2] = stone
    }
    return sharp(data, { raw: info }).png().toBuffer()
}

export async function stones() {
    const pieces: Record<string, Buffer> = {}
    const xs = [216, 333, 452, 570, 686, 802],
        ys = [262, 374, 486, 598, 711]
    for (let i = 0; i < 20; i++) {
        const x = i % 5,
            y = Math.floor(i / 5)
        // Remove the radial falloff from each sample before lighting the assembled room.
        const tile = crop(xs[x], ys[y], xs[x + 1] - xs[x], ys[y + 1] - ys[y])
        const { channels } = await tile
            .clone()
            .png()
            .toBuffer()
            .then((b) => sharp(b).stats())
        pieces["stone" + i] = await tile
            .linear(32 / channels[1].mean, 0)
            .png()
            .toBuffer()
    }
    const X = [0, 184, 339, 502, 660, 840, 1024],
        Y = [0, 180, 348, 512, 682, 844, 1024]
    for (let i = 0; i < 6; i++)
        for (let j = 0; j < 6; j++) {
            const side = i === 0 ? "w" : i === 5 ? "e" : ""
            const row = j === 0 ? "n" : j === 5 ? "s" : ""
            if (!side && !row) continue
            const key = row && side ? row + side : (row || side) + ((row ? i : j) - 1)
            const section = crop(X[i], Y[j], X[i + 1] - X[i], Y[j + 1] - Y[j])
            pieces[key] = row && side ? await unlitCorner(section) : await section.modulate({ saturation: 0.26 }).linear(0.86, 0).png().toBuffer()
        }
    pieces.wear = svg(
        64,
        64,
        repeat(
            55,
            (i) =>
                `<circle cx="${5 + Math.abs(Math.sin(i * 35)) * 48}" cy="${56 + Math.cos(i * 9) * 4}" r="${0.2 + (i % 4) * 0.18}" fill="#baa687" opacity=".14"/>`,
        ),
    )
    return pieces
}
