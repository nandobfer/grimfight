// Contact sheet from actual 1280x720 captures, enlarged without smoothing.
const sharp = require("sharp")
const fs = require("node:fs")
const { createHash } = require("node:crypto")
const path = require("node:path")
const root = "public/assets/arenas"
const hashes = Object.fromEntries(
    fs
        .readdirSync(root)
        .sort()
        .map((file) => [
            file,
            createHash("sha256")
                .update(fs.readFileSync(path.join(root, file)))
                .digest("hex"),
        ]),
)
fs.writeFileSync(path.join(__dirname, "sha256.json"), JSON.stringify(hashes, null, 2) + "\n")
async function sheet() {
    const pieces = []
    async function cut(file, left, top, width, height, x, y) {
        const input = await sharp(path.join(__dirname, file + ".jpg"))
            .extract({ left, top, width, height })
            .png()
            .toBuffer()
        pieces.push({ input, left: x, top: y })
    }
    const scene = "canvas-2-dragons-lair"
    await cut(scene, 300, 0, 680, 80, 0, 0)
    await cut(scene, 300, 548, 680, 94, 0, 82)
    await cut(scene, 300, 75, 87, 210, 0, 178)
    await cut(scene, 892, 75, 87, 210, 593, 178)
    await cut(scene, 390, 76, 172, 210, 89, 178)
    for (const [i, key] of ["buy", "partial", "open"].entries()) await cut("video-2-" + key, 874, 0, 108, 100, 263 + 110 * i, 178)
    await cut("video-2-tavern", 300, 540, 164, 108, 263, 280)
    await cut("video-2-shopkeeper", 816, 540, 164, 108, 428, 280)
    const raw = await sharp({ create: { width: 680, height: 388, channels: 3, background: "#0b0711" } })
        .composite(pieces)
        .png()
        .toBuffer()
    await sharp(raw).resize({ width: 1360, kernel: "nearest" }).png().toFile(path.join(__dirname, "details.png"))
    const comparison = await Promise.all(
        ["dark-dungeon", "infernal-throne", "dragons-lair"].map(async (id, i) => ({
            input: await sharp(path.join(__dirname, `canvas-2-${id}.jpg`))
                .extract({ left: 300, top: 0, width: 680, height: 644 })
                .png()
                .toBuffer(),
            left: i * 684,
            top: 0,
        })),
    )
    await sharp({ create: { width: 2048, height: 644, channels: 3, background: "#000" } })
        .composite(comparison)
        .webp({ quality: 94 })
        .toFile(path.join(__dirname, "comparison.webp"))
}
sheet()
