import type { Game } from "../../scenes/Game"
import type { ArenaGeometry } from "./ArenaGeometry"

/** Keep the painted border. Sample individual flagstones instead of stretching five across nine cells. */
export function renderArena(scene: Game, arena: ArenaGeometry) {
    const { appearance } = arena.definition
    let key = appearance.texture
    if (appearance.tileFloor) {
        const g = arena.grid
        const left = g.left - arena.x + arena.width / 2
        const top = g.top - arena.y + arena.height / 2
        key = [key, arena.width, arena.height, g.cols, g.rows, left, top, g.cellW, g.cellH].join("-")
        if (!scene.textures.exists(key)) {
            const texture = scene.textures.createCanvas(key, arena.width, arena.height)!
            const ctx = texture.context
            const image = scene.textures.get(appearance.texture).getSourceImage() as HTMLImageElement
            const dx = [0, 97, arena.width - 97, arena.width],
                dy = [0, 93, arena.height - 115, arena.height]
            const sx = [0, 162, 862, 1024],
                sy = [0, 155, 832, 1024]
            for (let j = 0; j < 3; j++)
                for (let i = 0; i < 3; i++) {
                    ctx.drawImage(image, sx[i], sy[j], sx[i + 1] - sx[i], sy[j + 1] - sy[j], dx[i], dy[j], dx[i + 1] - dx[i], dy[j + 1] - dy[j])
                }
            ctx.strokeStyle = "rgba(0,0,0,.58)"
            for (let j = 0; j < g.rows; j++)
                for (let i = 0; i < g.cols; i++) {
                    const x = left + i * g.cellW,
                        y = top + j * g.cellH
                    ctx.drawImage(image, 220 + (i % 5) * 117, 272 + (j % 4) * 111, 107, 100, x, y, g.cellW, g.cellH)
                    ctx.strokeRect(x, y, g.cellW, g.cellH)
                }
            texture.refresh()
        }
    }
    return scene.add.image(arena.x, arena.y, key).setDisplaySize(arena.width, arena.height).setDepth(-2).setPipeline("Light2D")
}
