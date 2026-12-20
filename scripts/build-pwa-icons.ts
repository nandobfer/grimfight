import sharp from "sharp"
import { mkdir, readFile, writeFile } from "node:fs/promises"
import { icon } from "../assets-src/pwa/icon.ts"

const check = process.argv.includes("--check")
if (!check) await mkdir("public/pwa", { recursive: true })
for (const [name, size] of Object.entries({
    "pwa/icon-192": 192,
    "pwa/icon-512": 512,
    "pwa/icon-maskable-512": 512,
    "pwa/apple-touch-icon": 180,
    favicon: 48,
})) {
    const path = `public/${name}.png`
    const data = await sharp(icon(name.includes("maskable")))
        .resize(size)
        .removeAlpha()
        .png()
        .toBuffer()
    if (!check) await writeFile(path, data)
    else if (!data.equals(await readFile(path))) throw Error(`Outdated ${path}`)
}
