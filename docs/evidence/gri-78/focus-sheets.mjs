// GRI-78: focused evidence sheets cut from the committed Saulo atlas, so the walk loop
// (including last -> first), the mask/face at 4x and both attack impact frames read at a glance.
//   node docs/evidence/gri-78/focus-sheets.mjs
import { readFileSync } from "node:fs"
import { join } from "node:path"
import sharp from "sharp"

const OUT = process.cwd() + "/docs/evidence/gri-78"
const atlas = JSON.parse(readFileSync("public/assets/spritesheets/characters/saulo.json", "utf8"))
const { data: png, info } = await sharp("public/assets/spritesheets/characters/saulo.png").raw().toBuffer({ resolveWithObject: true })

const FRAME = 64
const PAD = 2
const CELL = FRAME + PAD * 2
const BG = [20, 26, 32, 255]
const BORDER = [43, 54, 64, 255]

function sourceFrame(name) {
    const frame = atlas.frames[name]
    const out = new Uint8Array(FRAME * FRAME * 4)
    const trim = frame.spriteSourceSize
    for (let y = 0; y < frame.frame.h; y++) {
        for (let x = 0; x < frame.frame.w; x++) {
            const from = ((frame.frame.y + y) * info.width + frame.frame.x + x) * info.channels
            const to = ((trim.y + y) * FRAME + trim.x + x) * 4
            out.set(png.subarray(from, from + 4), to)
        }
    }
    return out
}

function sheet(rows, cols, frames, scale, file) {
    const width = cols * CELL
    const height = rows * CELL
    const pixels = new Uint8Array(width * height * 4)
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        const at = (y * width + x) * 4
        const inCell = (x % CELL) < PAD || (x % CELL) >= PAD + FRAME || (y % CELL) < PAD || (y % CELL) >= PAD + FRAME
        pixels.set(inCell ? BORDER : BG, at)
    }
    frames.forEach((name, index) => {
        const col = index % cols
        const row = Math.floor(index / cols)
        const sprite = sourceFrame(name)
        for (let y = 0; y < FRAME; y++) for (let x = 0; x < FRAME; x++) {
            const s = (y * FRAME + x) * 4
            const alpha = sprite[s + 3] / 255
            if (!alpha) continue
            const at = ((row * CELL + PAD + y) * width + col * CELL + PAD + x) * 4
            for (let c = 0; c < 3; c++) pixels[at + c] = Math.round(sprite[s + c] * alpha + pixels[at + c] * (1 - alpha))
            pixels[at + 3] = 255
        }
    })
    return sharp(Buffer.from(pixels), { raw: { width, height, channels: 4 } })
        .resize(width * scale, height * scale, { kernel: "nearest" })
        .webp({ quality: 90 })
        .toFile(join(OUT, file))
}

const directions = ["up", "left", "down", "right"]
const walk = directions.flatMap((direction) => {
    const frames = atlas.animations[`walking_${direction}`]
    return [...frames, frames[0]]
})
await sheet(4, 10, walk, 2, "walking-cycle.webp")
await sheet(1, 3, ["idle_down_0", "idle_left_0", "casting_down_3"], 4, "face-mask-4x.webp")
const impactFrames = (action) =>
    directions.map((direction) => {
        const clip = atlas.clips[`${action}_${direction}`]
        return atlas.animations[`${action}_${direction}`][clip.impactFrame - 1]
    })
await sheet(2, 4, [...impactFrames("attacking1"), ...impactFrames("attacking2")], 2, "attack-impacts.webp")
console.log("wrote walking-cycle.webp, face-mask-4x.webp and attack-impacts.webp")
