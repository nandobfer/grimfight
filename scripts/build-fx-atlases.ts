import { parseArgs } from "node:util"
import { readFile, mkdir, writeFile } from "node:fs/promises"
import sharp from "sharp"
import { withinFireBudget } from "./fire-atlas/budget.ts"
import { render, checkAtlas } from "./fx-rig/render.ts"
import { effects } from "./fx-rig/effects.ts"
import { FIRE_SEQUENCES } from "../src/game/fx/FireTextures.ts"

const {
    values: { check, only, sheet },
} = parseArgs({ options: { check: { type: "boolean" }, only: { type: "string" }, sheet: { type: "string" } } })
const dir = "public/assets/particles/rig"
if (new Set(effects.map((e) => e.id)).size !== effects.length || (only && !effects.some((e) => e.id === only)))
    throw Error("Duplicate or unknown FX id")
const size = async (file: string) => {
    const { width, height } = await sharp(file).metadata()
    return width * height * 4
}
let bytes = await size("public/assets/" + FIRE_SEQUENCES.torch.texturePath)
const inventory: Record<string, unknown> = {}
const outputs = []
for (const rig of effects) {
    const base = `${dir}/${rig.id}`
    if (only && only !== rig.id) {
        bytes += await size(base + ".png")
        continue
    }
    const atlas = await render(rig)
    const { json, rows, png, rgba } = atlas
    const text = JSON.stringify(json, null, 2) + "\n"
    bytes += rgba.length
    inventory[rig.id] = { rgba: rgba.length, png: png.length, json: Buffer.byteLength(text), ...json.meta.size }
    if (check) {
        await checkAtlas(base, atlas)
    } else outputs.push({ base, png, text })
    if (sheet) {
        await mkdir(sheet, { recursive: true })
        const width = rig.width * rig.resolution,
            height = rig.height * rig.resolution
        const contact = await sharp({ create: { width: width * 6, height: height * Math.ceil(rows.length / 6), channels: 4, background: "#201925" } })
            .composite(
                rows.map(({ rgba }, i) => ({
                    input: rgba,
                    raw: { width, height, channels: 4 },
                    left: (i % 6) * width,
                    top: Math.floor(i / 6) * height,
                })),
            )
            .png()
            .toBuffer()
        for (const scale of [1, 4])
            await sharp(contact)
                .resize(rig.width * 6 * scale)
                .toFile(`${sheet}/${rig.id}-${scale}.png`)
    }
}
if (!withinFireBudget(bytes)) throw Error("Fire texture budget exceeded")
if (!check) await mkdir(dir, { recursive: true })
for (const { base, png, text } of outputs) {
    await writeFile(base + ".png", png)
    await writeFile(base + ".json", text)
}
if (!only) {
    const path = "docs/evidence/gri-107/inventory.json",
        text = JSON.stringify({ inventory, includingTorch: bytes }, null, 2) + "\n"
    if (check) {
        if ((await readFile(path, "utf8")) !== text) throw Error("Stale inventory")
    } else await writeFile(path, text)
}
console.log(inventory, bytes, "RGBA bytes including torch")
