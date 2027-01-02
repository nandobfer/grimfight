import type { Game } from "../../../scenes/Game"
import { training, type Rect } from "../AdventureTypes"
import { tile } from "./DungeonGenerator"
import { fogSize as size, type DungeonVisibility } from "./DungeonVisibility"
import type { DungeonRig } from "./DungeonRig"

// Append contiguous runs at either fog or minimap scale. Full tiles need just one rectangle.
export function floorPath(ctx: Pick<CanvasRenderingContext2D,"rect">, mask: Int32Array, k: number, x: number, y: number, scale: number) {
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

const unit = tile / size
function gradient(t: number) {
    const amber = ((1 - t) * 37) / 255
    const keep = (1 - (t < 0.4 ? 250 - (29 * t) / 0.4 : (221 * (1 - t)) / 0.6) / 255) * (1 - amber)
    return { amber, keep }
}
// One entry per world pixel of radius. Cache the final RGBA of fully
// revealed samples for the common case of a single observer.
const ramp = Array.from({ length: training.sight + 1 }, (_, i) => gradient(i / training.sight))
const rgba = new Uint8ClampedArray(ramp.length * 4)
for (const [i, { amber, keep }] of ramp.entries()) {
    const shade = (202 / 255) * keep,
        alpha = shade + amber
    rgba.set(
        [(9 * shade + 255 * amber) / alpha, (11 * shade + 173 * amber) / alpha, (28 * shade + 70 * amber) / alpha, 255 * alpha],
        i * 4,
    )
}
const colors = new Uint32Array(rgba.buffer)
class FogTile {
    view = new Int32Array(size)
    memory = new Int32Array(size)
    fade = new Float32Array(size * size)
    terrain?: Uint8ClampedArray
    pending = false
    frame = 0
    solid = false
}

export class DungeonFog {
    private readonly images: Phaser.GameObjects.Image[]
    private texture: Phaser.Textures.CanvasTexture
    private cache = new Map<number, FogTile>()
    private frame = 0
    private left = 0
    private top = 0
    private splitX = 0
    private splitY = 0
    private simplified = false
    private revision = -1
    private pending = false
    private readonly terrain = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!
    private pixels!: ImageData
    private packed!: Uint32Array
    private generations = new Map<import("./DungeonOcclusion").DungeonOcclusion, number>()
    private upload!: Uint8Array
    private sources: import("./DungeonOcclusion").DungeonOcclusion[] = []
    constructor(
        private scene: Game,
        private sight: DungeonVisibility,
        private rig: DungeonRig,
    ) {
        this.terrain.canvas.width = this.terrain.canvas.height = size
        this.texture = scene.textures.createCanvas("adventure-fog", size, size)!
        this.images = Array.from({ length: 4 }, () =>
            scene.add.image(0, 0, this.texture.key).setOrigin(0).setDepth(11500).setScale(unit),
        )
    }
    // The texture is a circular buffer on both axes. Cropping at the wrap
    // points keeps overlapping world tiles in their original GPU slots.
    private position(cols: number, rows: number) {
        for (let i = 0; i < 4; i++) {
            const x = i & 1 ? 0 : this.splitX,
                y = i & 2 ? 0 : this.splitY
            const w = i & 1 ? this.splitX : cols - x,
                h = i & 2 ? this.splitY : rows - y
            const image = this.images[i]
            image.setVisible(w > 0 && h > 0)
            if (!w || !h) continue
            image.setCrop(1 + x * size, 1 + y * size, w * size, h * size)
            image.setPosition(
                (this.left - this.splitX + (i & 1 ? cols : 0)) * tile - unit,
                (this.top - this.splitY + (i & 2 ? rows : 0)) * tile - unit,
            )
        }
    }
    sync(view: Rect, simplified = false) {
        const x0 = Math.floor(view.x / tile) - 1,
            y0 = Math.floor(view.y / tile) - 1
        const cols = Math.ceil(view.width / tile) + 3,
            rows = Math.ceil(view.height / tile) + 3
        const { sight, texture } = this,
            { map } = sight.geo
        const dx = x0 - this.left,
            dy = y0 - this.top
        const resized = texture.width !== cols * size + 2 || texture.height !== rows * size + 2
        const rebuild = resized || simplified !== this.simplified || Math.abs(dx) >= cols || Math.abs(dy) >= rows
        const moved = rebuild || dx !== 0 || dy !== 0,
            changed = this.revision !== sight.revision
        if (!moved && !changed && !this.pending) return
        this.revision = sight.revision
        this.pending = false
        this.frame++
        if (resized) {
            texture.setSize(cols * size + 2, rows * size + 2)
            for (const image of this.images) image.setTexture(texture.key)
            this.pixels = texture.context.createImageData(cols * size, rows * size)
            this.packed = new Uint32Array(this.pixels.data.buffer)
            this.upload = new Uint8Array(texture.width * size * 4)
        }
        if (moved) {
            this.splitX = rebuild ? 0 : (this.splitX + dx + cols) % cols
            this.splitY = rebuild ? 0 : (this.splitY + dy + rows) % rows
            this.left = x0
            this.top = y0
            this.simplified = simplified
            this.position(cols, rows)
        }
        this.sources.length = 0
        let gradientChanged = this.generations.size !== sight.sources.size
        if (simplified)
            for (const source of sight.sources.values()) {
                this.sources.push(source)
                gradientChanged ||= this.generations.get(source) !== source.generation
            }
        if (gradientChanged || moved) {
            this.generations.clear()
            for (const source of this.sources) this.generations.set(source, source.generation)
        }
        const dt = Math.min(50, Math.max(1, this.scene.game.loop.delta))
        const reveal = 1 - Math.exp(-dt / 34),
            hide = 1 - Math.exp(-dt / 55)
        const gl = (this.scene.game.renderer as Phaser.Renderer.WebGL.WebGLRenderer).gl
        let uploading = false,
            premultiply = false,
            flip = false
        let previous: WebGLTexture | null = null
        for (let j = 0; j < rows; j++) {
            let start = -1
            for (let i = 0; i <= cols; i++) {
                const x = x0 + i - this.splitX + (i < this.splitX ? cols : 0),
                    y = y0 + j - this.splitY + (j < this.splitY ? rows : 0),
                    k = y * map.width + x
                const oldX = x - x0 + dx,
                    oldY = y - y0 + dy
                let dirty = i < cols && (rebuild || oldX < 0 || oldX >= cols || oldY < 0 || oldY >= rows)
                if (i < cols && x >= 0 && x < map.width && k >= 0 && k < map.cells.length) {
                    let cell = this.cache.get(k)
                    if (!cell) this.cache.set(k, (cell = new FogTile()))
                    cell.frame = this.frame
                    dirty ||= cell.pending
                    const solid = !map.cells[k] || !!sight.geo.closedDoorAt(k)
                    if (solid !== cell.solid) {
                        cell.solid = solid
                        cell.terrain = undefined
                        dirty = true
                    }
                    if (changed || dirty)
                        for (let r = 0; r < size; r++) {
                            const index = k * size + r
                            const v = sight.floorView[index] | (solid ? sight.faceView[index] : 0)
                            const m = sight.floorMemory[index] | (solid ? sight.faceMemory[index] : 0)
                            if (v !== cell.view[r] || m !== cell.memory[r] || (simplified && gradientChanged && v)) dirty = true
                            cell.view[r] = v
                            cell.memory[r] = m
                        }
                    if (dirty) {
                        if (!cell.terrain && sight.explored[k]) {
                            const ctx = this.terrain
                            ctx.fillStyle = "#05040a"
                            ctx.fillRect(0, 0, size, size)
                            ctx.globalAlpha = 0.32
                            this.rig.recall(ctx, x, y, 0, 0, size)
                            ctx.globalAlpha = 1
                            ctx.fillStyle = "#11183144"
                            ctx.fillRect(0, 0, size, size)
                            cell.terrain = ctx.getImageData(0, 0, size, size).data
                        }
                        this.paint(cell, k, x, y, i, j, reveal, hide, simplified)
                        this.pending ||= cell.pending
                    }
                } else if (dirty) {
                    for (let r = 0; r < size; r++) {
                        const p = ((j * size + r) * this.pixels.width + i * size) * 4
                        this.pixels.data.fill(0, p, p + size * 4)
                        for (let b = p + 3; b < p + size * 4; b += 4) this.pixels.data[b] = 255
                    }
                }
                if (rebuild) continue
                if (dirty && start < 0) start = i
                if (!dirty && start >= 0) {
                    if (!uploading && gl && !gl.isContextLost()) {
                        previous = gl.getParameter(gl.TEXTURE_BINDING_2D)
                        premultiply = gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL)
                        flip = gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL)
                        gl.bindTexture(gl.TEXTURE_2D, texture.source[0].glTexture!.webGLTexture)
                        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
                        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
                        uploading = true
                    }
                    this.flush(start * size, j * size, (i - start) * size, size, uploading ? gl : undefined)
                    start = -1
                }
            }
        }
        if (uploading) {
            gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premultiply)
            gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flip)
            gl.bindTexture(gl.TEXTURE_2D, previous)
        }
        if (moved) for (const [k, c] of this.cache) if (c.frame !== this.frame) this.cache.delete(k)
        if (rebuild) {
            this.flush(0, 0, this.pixels.width, this.pixels.height)
            texture.refresh()
        }
    }
    private paint(
        cell: FogTile,
        k: number,
        x: number,
        y: number,
        i: number,
        j: number,
        reveal: number,
        hide: number,
        simplified: boolean,
    ) {
        const { data, width } = this.pixels,
            terrain = cell.terrain
        cell.pending = false
        const solo = this.sources.length === 1 ? this.sources[0] : undefined
        for (let r = 0; r < size; r++) {
            let p = ((j * size + r) * width + i * size) * 4
            const dy = solo ? y * tile + (r + 0.5) * unit - solo.y : 0
            const left = solo ? x * tile + unit / 2 - solo.x : 0
            for (let col = 0; col < size; col++, p += 4) {
                const n = r * size + col,
                    bit = 1 << col,
                    visible = cell.view[r] & bit,
                    known = cell.memory[r] & bit
                const last = cell.fade[n]
                let f = visible ? last + (1 - last) * reveal : known ? last * (1 - hide) : 0
                if (f < 0.002) f = 0
                else if (f > 0.998) f = 1
                else cell.pending = true
                cell.fade[n] = f
                if (visible && f === 1 && solo) {
                    const dx = left + col * unit
                    this.packed[p >> 2] = colors[Math.min(training.sight, Math.round(Math.sqrt(dx * dx + dy * dy)))]
                    continue
                }
                const saved = known && terrain
                const red = saved ? terrain[n * 4] : 5,
                    green = saved ? terrain[n * 4 + 1] : 4,
                    blue = saved ? terrain[n * 4 + 2] : 10
                if (!visible) {
                    const glow = f * 0.075
                    data[p] = red + (255 - red) * glow
                    data[p + 1] = green + (255 - green) * glow
                    data[p + 2] = blue + (255 - blue) * glow
                    data[p + 3] = 255
                    continue
                }
                // Build the simplified overlay in premultiplied space. Only the
                // final mix can expose terrain, including directly under a lamp.
                let shade = simplified ? 202 / 255 : 0,
                    warm = 0
                for (let a = 0; a < this.sources.length; a++) {
                    const s = this.sources[a],
                        idx = k * size + r
                    if (!((s.floorView[idx] | s.face[idx]) & bit)) continue
                    const dx = x * tile + (col + 0.5) * unit - s.x,
                        dy = y * tile + (r + 0.5) * unit - s.y
                    const { amber, keep } = ramp[Math.min(training.sight, Math.round(Math.sqrt(dx * dx + dy * dy)))]
                    shade *= keep
                    warm = warm * keep + amber
                }
                const alpha = 1 - f + f * (shade + warm)
                data[p + 3] = 255 * alpha
                if (alpha === 0) continue
                data[p] = (red * (1 - f) + f * (9 * shade + 255 * warm)) / alpha
                data[p + 1] = (green * (1 - f) + f * (11 * shade + 173 * warm)) / alpha
                data[p + 2] = (blue * (1 - f) + f * (28 * shade + 70 * warm)) / alpha
            }
        }
    }
    // LINEAR samples half a texel beyond each crop. The one-texel gutter
    // duplicates the opposite edge, including diagonal neighbors at the corners.
    private flush(x: number, y: number, w: number, h: number, gl?: WebGLRenderingContext) {
        const { height } = this.pixels
        this.strip(x, y, w, h, y + 1, gl)
        if (y === 0) this.strip(x, 0, w, 1, height + 1, gl)
        if (y + h === height) this.strip(x, height - 1, w, 1, 0, gl)
    }
    private strip(x: number, y: number, w: number, h: number, destY: number, gl?: WebGLRenderingContext) {
        const { width } = this.pixels
        this.copy(x, y, w, h, x + 1, destY, gl)
        if (x === 0) this.copy(0, y, 1, h, width + 1, destY, gl)
        if (x + w === width) this.copy(width - 1, y, 1, h, 0, destY, gl)
    }
    private copy(x: number, y: number, w: number, h: number, destX: number, destY: number, gl?: WebGLRenderingContext) {
        const { texture, pixels, upload } = this
        texture.context.putImageData(pixels, destX - x, destY - y, x, y, w, h)
        if (!gl) return
        for (let r = 0; r < h; r++) {
            const p = ((y + r) * pixels.width + x) * 4
            upload.set(pixels.data.subarray(p, p + w * 4), r * w * 4)
        }
        gl.texSubImage2D(gl.TEXTURE_2D, 0, destX, destY, w, h, gl.RGBA, gl.UNSIGNED_BYTE, upload)
    }
    dispose() {
        this.generations.clear()
        this.cache.clear()
        this.sources.length = 0
        for (const image of this.images) image.destroy()
        this.scene.textures.remove(this.texture.key)
    }
}
