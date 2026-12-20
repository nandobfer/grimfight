import type { Game } from "../../../scenes/Game"
import { training, type Rect } from "../AdventureTypes"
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
    private history = document.createElement("canvas")
    private buffer = document.createElement("canvas")
    private lastX = 0
    private lastY = 0
    private remaining = 0
    sync(view: Rect, simplified = false) {
        const x0 = Math.floor(view.x / tile) - 1,
            y0 = Math.floor(view.y / tile) - 1
        const cols = Math.ceil(view.width / tile) + 3,
            rows = Math.ceil(view.height / tile) + 3
        const { sight, texture } = this
        const key = [x0, y0, cols, rows, sight.revision, simplified].join(":")
        if (this.key !== key) this.remaining = 220
        else if (this.remaining <= 0) return
        const delta = Math.max(1, this.scene.game.loop.delta)
        this.remaining -= delta
        this.key = key
        if (texture.width !== cols * size || texture.height !== rows * size) {
            texture.setSize(cols * size, rows * size)
            this.image.setTexture(texture.key)
        }
        this.image.setPosition(x0 * tile, y0 * tile)
        const ctx = texture.context,
            map = sight.geo.map
        const { width, height } = texture
        const mask = this.buffer
        if (mask.width !== width || mask.height !== height) {
            mask.width = width
            mask.height = height
        }
        const blend = mask.getContext("2d")!
        blend.clearRect(0, 0, width, height)
        blend.drawImage(this.history, (this.lastX - x0) * size, (this.lastY - y0) * size)
        this.lastX = x0
        this.lastY = y0
        // Decay only the illumination of recalled static terrain. Dynamic objects
        // are covered immediately outside the current geometric clip.
        const clip = (c: CanvasRenderingContext2D, floor: Int32Array, face: Int32Array, inverse = false) => {
            c.beginPath()
            if (inverse) c.rect(0, 0, width, height)
            for (let j = 0; j < rows; j++)
                for (let i = 0; i < cols; i++) {
                    const col = x0 + i,
                        k = (y0 + j) * map.width + col
                    if (col < 0 || col >= map.width || k < 0 || k >= map.cells.length) continue
                    floorPath(c, floor, k, i * size, j * size, size)
                    if (!map.cells[k] || sight.geo.closedDoorAt(k)) floorPath(c, face, k, i * size, j * size, size)
                }
            c.clip(inverse ? "evenodd" : "nonzero")
        }
        blend.save()
        clip(blend, sight.floorView, sight.faceView, true)
        blend.globalCompositeOperation = "destination-out"
        blend.fillStyle = `rgba(0,0,0,${this.remaining <= 0 ? 1 : 1 - Math.exp(-delta / 55)})`
        blend.fillRect(0, 0, width, height)
        blend.restore()
        blend.save()
        clip(blend, sight.floorView, sight.faceView)
        blend.fillStyle = `rgba(255,255,255,${this.remaining <= 0 ? 1 : 1 - Math.exp(-delta / 34)})`
        blend.fillRect(0, 0, width, height)
        blend.restore()
        ctx.fillStyle = "#05040a"
        ctx.fillRect(0, 0, width, height)
        ctx.save()
        clip(ctx, sight.floorMemory, sight.faceMemory)
        ctx.globalAlpha = 0.32
        for (let j = 0; j < rows; j++)
            for (let i = 0; i < cols; i++) {
                const col = x0 + i,
                    row = y0 + j
                if (col >= 0 && col < map.width && sight.explored[row * map.width + col])
                    this.rig.recall(ctx, col, row, i * size, j * size, size)
            }
        ctx.globalAlpha = 1
        ctx.fillStyle = "#11183144"
        ctx.fillRect(0, 0, width, height)
        ctx.globalAlpha = 0.075
        ctx.drawImage(mask, 0, 0)
        ctx.restore()
        ctx.save()
        clip(ctx, sight.floorView, sight.faceView)
        // Fade in new samples, never punch holes in unexplored or remembered areas.
        ctx.globalCompositeOperation = "destination-out"
        ctx.drawImage(mask, 0, 0)
        if (simplified) {
            ctx.globalCompositeOperation = "source-over"
            ctx.fillStyle = "#090b1cca"
            ctx.fillRect(0, 0, width, height)
            for (const source of sight.sources.values()) {
                const x = (source.x * size) / tile - x0 * size,
                    y = (source.y * size) / tile - y0 * size
                const gradient = ctx.createRadialGradient(x, y, 0, x, y, (training.sight * size) / tile)
                gradient.addColorStop(0, "#fffffffa")
                gradient.addColorStop(0.4, "#ffffffdd")
                gradient.addColorStop(1, "#ffffff00")
                ctx.save()
                if (sight.sources.size > 1) clip(ctx, source.floorView, source.face)
                ctx.globalCompositeOperation = "destination-out"
                ctx.fillStyle = gradient
                ctx.fillRect(0, 0, width, height)
                const warmth = ctx.createRadialGradient(x, y, 0, x, y, (training.sight * size) / tile)
                warmth.addColorStop(0, "#ffad4625")
                warmth.addColorStop(1, "#ffad4600")
                ctx.globalCompositeOperation = "source-over"
                ctx.fillStyle = warmth
                ctx.fillRect(0, 0, width, height)
                ctx.restore()
            }
        }
        ctx.restore()
        this.buffer = this.history
        this.history = mask
        texture.refresh()
    }
    dispose() {
        this.image.destroy()
        this.scene.textures.remove(this.texture.key)
    }
}
