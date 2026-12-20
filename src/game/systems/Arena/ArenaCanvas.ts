import { chestLayout } from "./ArenaInteractiveLayout"
import type { ArenaSizeId } from "./ArenaDefinition"
import type { ArenaGeometry } from "./ArenaGeometry"
import type { compose } from "./ArenaComposition"

export function previewPath(theme: string, size: ArenaSizeId) {
    return `arenas/previews/${theme}/${size}.webp`
}

export function canvasSize(a: ArenaGeometry) {
    return { width: Math.round(a.width * 1.5), height: Math.round(a.height * 1.5) }
}

type Cut = { cutX: number; cutY: number; cutWidth: number; cutHeight: number }

export function paintArena(ctx: CanvasRenderingContext2D, image: CanvasImageSource, frame: (name: string) => Cut,
    a: ArenaGeometry, plan: ReturnType<typeof compose>, preview = false) {
    const { theme, pieces, anchors, floorEnd } = plan
    const { width, height } = canvasSize(a)
    function draw() {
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
            const f = frame(p.frame)
            if (i === floorEnd) {
                const shade = ctx.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, Math.min(width, height) * 0.52)
                shade.addColorStop(0, "#00000000")
                shade.addColorStop(0.58, "#00000440")
                shade.addColorStop(1, plan.interactives ? "#000007ec" : "#00000750")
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
        if (!preview) return
        const overlay = (name: string, x: number, y: number, w: number, h: number) => {
            const f = frame(name)
            ctx.drawImage(image, f.cutX, f.cutY, f.cutWidth, f.cutHeight, X(x), Y(y), X(x+w)-X(x), Y(y+h)-Y(y))
        }
        for (const p of plan.effects) overlay(p.frame + p.phase, p.x, p.y, p.w, p.h)
        for (const role of ["shop", "tavern"] as const) {
            const p = theme.interactives[role]
            overlay(p.idle[0], anchors[role].x-p.pivot.x, anchors[role].y-p.pivot.y, p.size, p.size)
        }
        const chest = theme.interactives.chest
        const spot = chestLayout({ x: anchors.left, y: anchors.top, width: a.width, height: a.height }, chest)
        overlay(chest.idle[0], spot.x, spot.y, chest.size, chest.size)
    }
    draw()
}
