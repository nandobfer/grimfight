import type { Game } from "../../scenes/Game"
import type { ArenaGeometry } from "./ArenaGeometry"
import type { compose } from "./ArenaComposition"

export function renderArena(scene: Game, a: ArenaGeometry, key: string, plan: ReturnType<typeof compose>) {
    const { theme, pieces, anchors, floorEnd } = plan
    const atlas = scene.textures.get(theme.id)
    const image = atlas.getSourceImage() as HTMLImageElement
    const width = Math.round(a.width * 1.5),
        height = Math.round(a.height * 1.5)
    const texture = scene.textures.createCanvas(key, width, height)
    if (!texture) throw Error("Falha ao criar cenário.")
    try {
        const ctx = texture.context
        const X = (x: number) => Math.round(((x - anchors.left) * width) / a.width),
            Y = (y: number) => Math.round(((y - anchors.top) * height) / a.height)
        ctx.fillStyle = "#09070b"
        ctx.fillRect(0, 0, width, height)
        const glow = (x: number, y: number, r: number, color: string) => {
            const gradient = ctx.createRadialGradient(X(x), Y(y), 0, X(x), Y(y), r * 1.5)
            gradient.addColorStop(0, color)
            gradient.addColorStop(1, "transparent")
            ctx.fillStyle = gradient
            const radius = Math.ceil(r * 1.5)
            ctx.fillRect(X(x) - radius, Y(y) - radius, 2 * radius, 2 * radius)
        }
        for (const [i, p] of pieces.entries()) {
            const f = atlas.get(p.frame)
            if (i === floorEnd) {
                const shade = ctx.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, Math.min(width, height) * 0.52)
                shade.addColorStop(0, "#00000000")
                shade.addColorStop(0.58, "#00000440")
                shade.addColorStop(1, "#000007ec")
                ctx.fillStyle = shade
                ctx.fillRect(0, 0, width, height)
                ctx.shadowColor = "#040207"
                ctx.shadowBlur = 22
            }
            if (i === plan.decorStart && theme.river)
                for (const p of plan.effects) if (p.frame === theme.river) glow(p.x + 12, p.y + p.h / 2, 115, theme.riverGlow ?? "#ff290029")
            ctx.drawImage(image, f.cutX, f.cutY, f.cutWidth, f.cutHeight, X(p.x), Y(p.y), X(p.x + p.w) - X(p.x), Y(p.y + p.h) - Y(p.y))
        }
        ctx.shadowBlur = 0
        for (const t of anchors.torches) glow(t.x, t.y, 97, theme.halo)
        texture.refresh()
        return scene.add.image(a.x, a.y, key).setDisplaySize(a.width, a.height).setDepth(-2).setPipeline("Light2D")
    } catch (e) {
        scene.textures.remove(key)
        throw e
    }
}
