import type { Game } from "../../../scenes/Game"
import { training, type Point, type Rect } from "../AdventureTypes"
import { tile } from "./DungeonGenerator"
import type { DungeonVisibility } from "./DungeonVisibility"
import type { DungeonRig } from "./DungeonRig"

const size = 32
export class DungeonFog {
    private image: Phaser.GameObjects.Image
    private texture: Phaser.Textures.CanvasTexture
    private key = ""
    private blockers = new Set<Rect>()
    // Project each facing edge away from the hero. Consistent winding makes
    // overlapping shadows a union, including the area outside the sight disk.
    private clipShadow(ctx: CanvasRenderingContext2D, hero: Point, x: number, y: number) {
        const radius = training.sight
        ctx.beginPath()
        ctx.rect(0, 0, ctx.canvas.width, ctx.canvas.height)
        ctx.save()
        ctx.translate(x, y)
        ctx.scale(size / tile, size / tile)
        ctx.moveTo(radius, 0)
        ctx.arc(0, 0, radius, 0, -2 * Math.PI, true)
        ctx.closePath()
        const edge = (ax: number, ay: number, bx: number, by: number, depth: number) => {
            if (depth <= 0 || depth >= radius) return
            const factor = radius / depth
            ctx.moveTo(ax, ay)
            ctx.lineTo(ax * factor, ay * factor)
            ctx.lineTo(bx * factor, by * factor)
            ctx.lineTo(bx, by)
            ctx.closePath()
        }
        this.blockers.clear()
        for (const wall of this.sight.geo.nearby(
            { x: hero.x - radius, y: hero.y - radius },
            { x: hero.x + radius, y: hero.y + radius },
        )) {
            if (this.blockers.has(wall)) continue
            this.blockers.add(wall)
            const l = wall.x - hero.x,
                t = wall.y - hero.y,
                r = l + wall.width,
                b = t + wall.height
            edge(l, t, l, b, l)
            edge(r, b, r, t, -r)
            edge(r, t, l, t, t)
            edge(l, b, r, b, -b)
        }
        ctx.restore()
        ctx.clip()
    }
    constructor(
        private scene: Game,
        private sight: DungeonVisibility,
        private rig: DungeonRig,
    ) {
        this.texture = scene.textures.createCanvas("adventure-fog", size, size)!
        this.image = scene.add
            .image(0, 0, this.texture.key)
            .setOrigin(0)
            .setDepth(11500)
            .setScale(tile / size)
    }
    sync(view: Rect, hero: Point) {
        const x0 = Math.floor(view.x / tile) - 1,
            y0 = Math.floor(view.y / tile) - 1
        const cols = Math.ceil(view.width / tile) + 3,
            rows = Math.ceil(view.height / tile) + 3
        const { sight, texture } = this
        const key = [x0, y0, cols, rows, sight.revision].join(":")
        if (this.key === key) return
        this.key = key
        if (texture.width !== cols * size || texture.height !== rows * size) {
            texture.setSize(cols * size, rows * size)
            this.image.setTexture(texture.key)
        }
        this.image.setPosition(x0 * tile, y0 * tile)
        const ctx = texture.context,
            map = sight.geo.map
        const x = (hero.x * size) / tile - x0 * size,
            y = (hero.y * size) / tile - y0 * size
        const shade = ctx.createRadialGradient(x, y, 0, x, y, (training.sight * size) / tile)
        shade.addColorStop(0, "#ffad421a")
        shade.addColorStop(0.35, "#ec994406")
        shade.addColorStop(0.74, "#100d2144")
        shade.addColorStop(1, "#070611da")
        ctx.clearRect(0, 0, texture.width, texture.height)
        ctx.fillStyle = shade
        ctx.fillRect(0, 0, texture.width, texture.height)
        ctx.save()
        this.clipShadow(ctx, hero, x, y)
        for (let j = 0; j < rows; j++)
            for (let i = 0; i < cols; i++) {
                const col = i + x0,
                    row = j + y0,
                    k = row * map.width + col
                // Keep the exposed face of a solid tile; floor tiles can be partially shadowed.
                if (col >= 0 && col < map.width && sight.exposedFace[k]) continue
                const known = col >= 0 && col < map.width && sight.explored[k]
                ctx.fillStyle = "#05040a"
                ctx.fillRect(i * size, j * size, size, size)
                if (known) {
                    ctx.globalAlpha = 0.39
                    this.rig.recall(ctx, col, row, i * size, j * size, size)
                    ctx.globalAlpha = 1
                    ctx.fillStyle = "#14192e44"
                    ctx.fillRect(i * size, j * size, size, size)
                }
            }
        for (const d of sight.geo.doors) {
            const r = d.bounds
            for (let j = r.y / tile; j < (r.y + r.height) / tile; j++)
                for (let i = r.x / tile; i < (r.x + r.width) / tile; i++) {
                    const k = j * map.width + i
                    if (!sight.explored[k] || sight.visible[k]) continue
                    ctx.fillStyle = d.open ? "#387c7833" : "#59391f88"
                    ctx.fillRect((i - x0) * size, (j - y0) * size, size, size)
                }
        }
        ctx.restore()
        texture.refresh()
    }
    dispose() {
        this.image.destroy()
        this.scene.textures.remove(this.texture.key)
    }
}
