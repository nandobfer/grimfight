/** Transparent-border trimming on raw RGBA buffers. Pure: no image library involved. */
import { createHash } from "node:crypto"

export interface Rect {
    x: number
    y: number
    width: number
    height: number
}

/** Smallest rectangle holding every pixel with alpha > 0, or null when the frame is fully transparent. */
export function alphaBounds(data: Uint8Array, width: number, height: number): Rect | null {
    if (data.length < width * height * 4) throw new Error(`RGBA buffer too small for ${width}x${height}`)

    let minX = width
    let minY = height
    let maxX = -1
    let maxY = -1

    for (let y = 0; y < height; y++) {
        const row = y * width * 4
        for (let x = 0; x < width; x++) {
            if (data[row + x * 4 + 3] === 0) continue
            if (x < minX) minX = x
            if (x > maxX) maxX = x
            if (y < minY) minY = y
            if (y > maxY) maxY = y
        }
    }

    if (maxX < 0) return null
    return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 }
}

/** Area kept from a frame: its alpha bounds, or a single transparent pixel when it is empty. */
export function trimRect(data: Uint8Array, width: number, height: number): Rect {
    return alphaBounds(data, width, height) ?? { x: 0, y: 0, width: 1, height: 1 }
}

/** Copies `rect` out of a raw RGBA buffer of the given width. */
export function cropRgba(data: Uint8Array, width: number, rect: Rect): Uint8Array {
    const out = new Uint8Array(rect.width * rect.height * 4)
    for (let row = 0; row < rect.height; row++) {
        const start = ((rect.y + row) * width + rect.x) * 4
        out.set(data.subarray(start, start + rect.width * 4), row * rect.width * 4)
    }
    return out
}

/**
 * Identity of a trimmed frame for deduplication: its size and its pixels. Equal bytes with
 * different dimensions (a 1x2 and a 2x1 crop of the same two pixels) are different frames.
 */
export function frameDedupeKey(rect: Pick<Rect, "width" | "height">, pixels: Uint8Array): string {
    return `${rect.width}x${rect.height}:${createHash("sha1").update(pixels).digest("hex")}`
}

/** Writes a raw RGBA block into a page buffer at (x, y). */
export function blitRgba(page: Uint8Array, pageWidth: number, block: Uint8Array, rect: Rect): void {
    for (let row = 0; row < rect.height; row++) {
        const source = row * rect.width * 4
        page.set(block.subarray(source, source + rect.width * 4), ((rect.y + row) * pageWidth + rect.x) * 4)
    }
}
