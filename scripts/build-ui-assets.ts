import sharp from "sharp"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { turn } from "../assets-src/ui/coin.ts"
import { heart } from "../assets-src/ui/health-heart.ts"
import { skull } from "../assets-src/ui/floor-skull.ts"
import { coin, heartPath, skullPath } from "../src/game/ui/CounterAssets.ts"

const check = process.argv.includes("--check")
if (!check) mkdirSync("public/assets/ui", { recursive: true })
async function exportStrip(path: string, frames: string[]) {
    const size = coin.size
    const inputs = await Promise.all(
        frames.map(async (body, i) => {
            const input = await sharp(
                Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 64 64">${body}</svg>`),
            )
                .resize(size)
                .png()
                .toBuffer()
            const alpha = await sharp(input).extractChannel("alpha").raw().toBuffer()
            if (
                !alpha.some((a) => a > 128) ||
                alpha.some((a, n) => a > 32 && (n < size || n >= size * (size - 1) || n % size === 0 || n % size === size - 1))
            )
                throw Error(`Empty or clipped: ${path}:${i}`)
            return { input, left: i * size, top: 0 }
        }),
    )
    const png = await sharp({ create: { width: frames.length * size, height: size, channels: 4, background: "#00000000" } })
        .composite(inputs)
        .png()
        .toBuffer()
    const file = `public/assets/${path}`
    if (!check) writeFileSync(file, png)
    else if (!readFileSync(file).equals(png)) throw Error(`Stale ${file}`)
}
await exportStrip(
    coin.path,
    Array.from({ length: coin.frames }, (_, i) => turn(i)),
)
await exportStrip(heartPath, [heart])
await exportStrip(skullPath, [skull])
