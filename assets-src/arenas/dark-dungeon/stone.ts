import { slab } from "./floor.ts"
import { wall } from "./masonry.ts"
import { svg, repeat } from "../shared/art.ts"

export async function stones() {
    const pieces: Record<string, Buffer> = {}
    const xs = [216, 333, 452, 570, 686, 802],
        ys = [262, 374, 486, 598, 711]
    for (let i = 0; i < 20; i++) {
        const x = i % 5,
            y = Math.floor(i / 5)
        pieces["stone" + i] = await slab(i, xs[x + 1] - xs[x], ys[y + 1] - ys[y])
    }
    const X = [0, 184, 339, 502, 660, 840, 1024],
        Y = [0, 180, 348, 512, 682, 844, 1024]
    for (let i = 0; i < 6; i++)
        for (let j = 0; j < 6; j++) {
            const side = i === 0 ? "w" : i === 5 ? "e" : ""
            const row = j === 0 ? "n" : j === 5 ? "s" : ""
            if (!side && !row) continue
            const key = row && side ? row + side : (row || side) + ((row ? i : j) - 1)
            pieces[key] = await wall(key, X[i + 1] - X[i], Y[j + 1] - Y[j], i * 13 + j * 17)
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
