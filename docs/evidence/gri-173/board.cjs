const sharp = require("sharp")
const fs = require("node:fs")
process.chdir(__dirname)
async function board() {
    const layers = []
    const themes = ["dark-dungeon", "infernal-throne", "frozen-cathedral", "forgotten-forest"]
    for (const [i, theme] of themes.entries()) {
        const file = `../../../public/assets/arenas/${theme}`
        const { frames } = JSON.parse(fs.readFileSync(file + ".json", "utf8"))
        for (const [j, role] of ["shop", "tavern", "chest"].entries()) {
            for (const frame of [role + "-base", role + (role === "chest" ? "-active0" : "-idle0")]) {
                const { x, y, w, h } = frames[frame].frame
                layers.push({
                    input: await sharp(file + ".png")
                        .extract({ left: x, top: y, width: w, height: h })
                        .png()
                        .toBuffer(),
                    left: 16 + 224 * j + (192 - w) / 2,
                    top: 16 + 216 * i + (192 - h) / 2,
                })
            }
        }
    }
    await sharp({ create: { width: 672, height: 872, channels: 3, background: "#191822" } })
        .composite(layers)
        .png()
        .toFile("pieces.png")
}
board()
