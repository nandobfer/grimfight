// Run here after capture.cjs. Use the original screenshots; do not redraw the game.
const sharp = require("sharp")
const { writeFileSync } = require("node:fs")
async function compare() {
    const labels = ["5×5", "7×7", "9×8"]
    const report = ["| Tamanho | Ambiente | Quadros | FPS | média / P95 / P99 (ms) | CPU render (ms) | RGBA MiB | luzes |", "|---|---|---:|---:|---|---:|---:|---:|"]
    for (const [i, label] of labels.entries()) {
        const themes = ["before", "dark-dungeon", "infernal-throne"]
        for (const id of themes) {
            const { fight: s } = require(`./${i}-${id}.json`)
            const { frame: f } = s
            report.push(
                `| ${label} | [${id}](${i}-${id}.json) | ${f.samples} | ${f.fps.value?.toFixed(1) ?? '—'} | ${[f.average, f.p95, f.p99].map((m) => m.value?.toFixed(1) ?? '—').join(" / ")} | ${s.phases.renderCpu.average.value?.toFixed(2) ?? '—'} | ${(s.memory.textureRgbaBytes.value / 1048576).toFixed(1)} | ${s.counts.lights.value} |`,
            )
        }
        for (const phase of ["idle", "fight"]) {
            const tiles = await Promise.all(
                themes.map(async (id, j) => ({
                    left: j * 720,
                    top: 0,
                    input: await sharp(`${i}-${id}-${phase}.jpg`).extract({ left: 280, top: 0, width: 720, height: 720 }).png().toBuffer(),
                })),
            )
            await sharp({ create: { width: 2160, height: 720, channels: 3, background: "black" } })
                .composite(tiles)
                .webp({ quality: 95 })
                .toFile(`${i}-${phase}.webp`)
        }
    }
    await sharp("0-idle.webp").extract({ left: 720, top: 70, width: 1440, height: 270 }).resize(2880).webp({ quality: 95 }).toFile("detail.webp")
    writeFileSync("metrics.md", report.join("\n") + "\n")
}
compare()
