import type { Game } from "../../../scenes/Game"
import { training, type Point, type Rect } from "../AdventureTypes"
import { tile } from "./DungeonGenerator"
import { fogSize as size, type DungeonVisibility } from "./DungeonVisibility"
import type { DungeonRig } from "./DungeonRig"

// Append contiguous runs at either fog or minimap scale. Full tiles need just one rectangle.
export function floorPath(ctx: CanvasRenderingContext2D, mask: Int32Array, k: number, x: number, y: number, scale: number) {
    const unit = scale / size
    for (let row = 0; row < size;) {
        const start = row
        let bits = mask[k * size + row++]
        while (row < size && mask[k * size + row] === bits) row++
        while (bits) {
            const end = size - Math.clz32(bits)
            const first = Math.clz32(~(bits << (size - end)))
            ctx.rect(x + (end - first) * unit, y + start * unit, first * unit, (row - start) * unit)
            bits &= ~(-1 << (end - first))
        }
    }
}

export class DungeonFog {
    private image: Phaser.GameObjects.Image
    private texture: Phaser.Textures.CanvasTexture
    private key = ""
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
    sync(view: Rect, hero: Point, joint=false) {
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
        ctx.fillStyle = "#05040a"
        ctx.fillRect(0, 0, texture.width, texture.height)
        ctx.save()
        ctx.beginPath()
        for (let j = 0; j < rows; j++)
            for (let i = 0; i < cols; i++) {
                const col = i + x0,
                    k = (j + y0) * map.width + col
                if (col < 0 || col >= map.width || !sight.explored[k]) continue
                if (map.cells[k]) floorPath(ctx, sight.floorMemory, k, i * size, j * size, size)
                else ctx.rect(i * size, j * size, size, size)
            }
        ctx.clip()
        for (let j = 0; j < rows; j++)
            for (let i = 0; i < cols; i++) {
                const col = i + x0,
                    row = j + y0,
                    k = row * map.width + col
                // Keep the exposed face of a solid tile; floor tiles can be partially shadowed.
                if (col >= 0 && col < map.width && sight.exposedFace[k]) continue
                const known = col >= 0 && col < map.width && sight.explored[k]
                if (known) {
                    ctx.globalAlpha = 0.39
                    this.rig.recall(ctx, col, row, i * size, j * size, size)
                    ctx.globalAlpha = 1
                    ctx.fillStyle = "#14192e44"
                    ctx.fillRect(i * size, j * size, size, size)
                }
            }
        ctx.restore()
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
        ctx.save()
        ctx.beginPath()
        for (let j = 0; j < rows; j++)
            for (let i = 0; i < cols; i++) {
                const col = i + x0,
                    k = (j + y0) * map.width + col
                if (col < 0 || col >= map.width || !sight.explored[k]) continue
                if (sight.exposedFace[k]) ctx.rect(i * size, j * size, size, size)
                else if (map.cells[k]) floorPath(ctx, sight.floorView, k, i * size, j * size, size)
            }
        ctx.clip()
        ctx.clearRect(0, 0, texture.width, texture.height)
        ctx.fillStyle = joint ? '#ffad4210' : shade
        ctx.fillRect(0, 0, texture.width, texture.height)
        ctx.restore()
        texture.refresh()
    }
    dispose() {
        this.image.destroy()
        this.scene.textures.remove(this.texture.key)
    }
}
