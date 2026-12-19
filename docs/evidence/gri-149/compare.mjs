import sharp from "sharp"
import { readFile, copyFile } from "node:fs/promises"
import { deepStrictEqual, equal, ok } from "node:assert/strict"
import { join } from "node:path"

const dir = process.argv[2]
const out = "docs/evidence/gri-149"
const { clips } = JSON.parse(await readFile("public/assets/particles/rig/slime-split-splash.json"))
const duration = (clips.play.count * 60) / clips.play.fps
for (const mode of ["canvas", "webgl"]) {
    const logs = await Promise.all(
        ["before", "after"].map(async (label) => {
            const file = `${label}-${mode}.json`
            await copyFile(join(dir, file), join(out, file))
            return JSON.parse(await readFile(join(dir, file)))
        }),
    )
    deepStrictEqual(logs[0].events, logs[1].events)
    equal(logs[1].remaining, 0)
    const fx = logs[1].lifetimes
    for (const [step, count] of [
        [1, 4],
        [72, 4],
        [143, 2],
        [187, 0],
        [230, 2],
    ]) {
        equal(fx.filter((f) => f.step === step).length, count)
    }
    for (const { step, end } of fx) {
        const elapsed = end - step
        if (step === 230) equal(end, 242)
        else ok(Math.abs(elapsed - (step === 1 ? duration : step === 72 ? 18 + (duration - 18) / 2 : duration / 2)) <= 1)
    }
}
const region = { left: 150, top: 178, width: 440, height: 260 }
const frames = []
for (let i = 0; i < 85; i++) {
    const pair = await Promise.all(
        ["before", "after"].map((label) =>
            sharp(join(dir, `${label}-canvas-${i}.jpg`))
                .extract(region)
                .png()
                .toBuffer(),
        ),
    )
    frames.push(
        await sharp({ create: { width: region.width * 2, height: region.height, channels: 3, background: "black" } })
            .composite(pair.map((input, j) => ({ input, left: j * region.width, top: 0 })))
            .raw()
            .toBuffer(),
    )
}
await sharp(Buffer.concat(frames), {
    raw: { width: region.width * 2, height: region.height * frames.length, pageHeight: region.height, channels: 4 },
})
    .webp({ delay: 50, loop: 0, quality: 88 })
    .toFile(join(out, "comparison.webp"))
for (const [i, name] of ["high", "normal", "low", "heal", "split", "reset"].entries()) {
    await sharp(join(dir, `after-webgl-${i}.jpg`))
        .extract(region)
        .toFile(join(out, name + ".png"))
}
