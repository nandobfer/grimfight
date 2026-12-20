import type { DungeonOcclusion } from "./DungeonOcclusion"
import { training } from "../AdventureTypes"
import { tile } from "./DungeonGenerator"
import { fogSize } from "./DungeonSurfaceMask"
type Light = Phaser.GameObjects.Light
type Slot = { source: DungeonOcclusion; generation: number; left: number; top: number; index: number }
export class DungeonShadowAtlas {
    readonly slots = new Map<Light, Slot>()
    readonly texture: Phaser.Textures.Texture
    private pixels: Uint8Array
    private readonly coverage: Uint8Array
    private size: number
    private cols: number
    private readonly invalidate = () => {
        for (const slot of this.slots.values()) slot.generation = -1
    }
    constructor(
        private readonly scene: Phaser.Scene,
        count: number,
        readonly step: number,
    ) {
        this.size = Math.ceil((training.sight * 2) / step) + 4
        this.cols = Math.ceil(Math.sqrt(count))
        const w = this.size * this.cols,
            h = this.size * Math.ceil(count / this.cols)
        this.texture = scene.textures.addUint8Array("dungeon-shadow", new Uint8Array(w * h * 4), w, h)!
        this.texture.setFilter(1)
        this.pixels = new Uint8Array(this.size * this.size * 4)
        this.coverage = new Uint8Array(this.size * this.size)
        scene.game.renderer.on("restorewebgl", this.invalidate)
    }
    sync(gl: WebGLRenderingContext, sources: Map<Light, DungeonOcclusion>) {
        for (const light of this.slots.keys()) if (!sources.has(light)) this.slots.delete(light)
        for (const [light, source] of sources) {
            let slot = this.slots.get(light)
            if (slot?.source === source && slot.generation === source.generation) continue
            if (!slot) {
                let index = 0
                while ([...this.slots.values()].some((s) => s.index === index)) index++
                slot = { source, generation: 0, index, left: 0, top: 0 }
                this.slots.set(light, slot)
            }
            slot.source = source
            slot.generation = source.generation
            const { step, size, pixels, coverage } = this,
                tx = this.texture.source[0].glTexture
            const x0 = (slot.index % this.cols) * size,
                y0 = Math.floor(slot.index / this.cols) * size
            const left = Math.floor(source.x / step) - Math.floor(size / 2),
                top = Math.floor(source.y / step) - Math.floor(size / 2)
            slot.left = x0 - left
            slot.top = y0 - top
            coverage.fill(0)
            const stride = (step * fogSize) / tile,
                span = tile / step
            for (const k of source.keys) {
                const x = (k % source.geo.map.width) * span - left,
                    y = Math.floor(k / source.geo.map.width) * span - top
                for (let j = 0; j < span; j++) {
                    if (y + j < 1 || y + j >= size - 1) continue
                    const offset = k * fogSize + j * stride
                    let row = source.floorView[offset] | source.face[offset]
                    if (stride === 2) row &= source.floorView[offset + 1] | source.face[offset + 1]
                    if (!row) continue
                    for (let i = Math.max(0, 1 - x); i < span && x + i < size - 1; i++) {
                        const mask = ((1 << stride) - 1) << (i * stride)
                        if ((row & mask) !== mask) continue
                        let weight = 1
                        if (source.face[offset] & mask) {
                            for (let r = 0; r < stride; r++)
                                for (let c = 0; c < stride; c++)
                                    weight = Math.min(weight, source.faceWeight(k, i * stride + c, j * stride + r))
                        }
                        coverage[(y + j) * size + x + i] = Math.round(255 * weight)
                    }
                }
            }
            // Interpolate from edge to interior using the original coverage,
            // independent of traversal order. Never spread light into a blocker.
            pixels.fill(0)
            for (let i = size; i < coverage.length - size; i++) {
                if (!coverage[i]) continue
                const neighbor = Math.min(coverage[i - 1], coverage[i + 1], coverage[i - size], coverage[i + size])
                pixels[i * 4] = Math.round((coverage[i] * (120 + ((255 - 120) * neighbor) / 255)) / 255)
                pixels[i * 4 + 3] = 255
            }
            gl.activeTexture(gl.TEXTURE2)
            gl.bindTexture(gl.TEXTURE_2D, tx!.webGLTexture)
            gl.texSubImage2D(gl.TEXTURE_2D, 0, x0, y0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
            gl.activeTexture(gl.TEXTURE0)
        }
    }
    dispose() {
        this.scene.game.renderer.off("restorewebgl", this.invalidate)
        this.slots.clear()
        this.texture.destroy()
    }
}
