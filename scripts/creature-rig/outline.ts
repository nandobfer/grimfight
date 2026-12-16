/** Pixel passes on raw RGBA frames (outline, mirror). Pure: no image library involved. */

export interface Rgb {
    r: number
    g: number
    b: number
}

export function parseHexColor(hex: string): Rgb {
    const match = /^#([0-9a-f]{6})$/i.exec(hex)
    if (!match) throw new Error(`Expected a #rrggbb color, got "${hex}"`)
    const value = Number.parseInt(match[1], 16)
    return { r: (value >> 16) & 0xff, g: (value >> 8) & 0xff, b: value & 0xff }
}

/**
 * Pixels that receive the contour: not part of the silhouette (alpha below `threshold` in the
 * body layer) but touching a silhouette pixel on one of their four sides. One pixel wide.
 */
export function outlineMask(body: Uint8Array, width: number, height: number, threshold: number): Uint8Array {
    if (body.length < width * height * 4) throw new Error(`RGBA buffer too small for ${width}x${height}`)
    const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < width && y < height && body[(y * width + x) * 4 + 3] >= threshold
    const mask = new Uint8Array(width * height)

    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            if (solid(x, y)) continue
            if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) mask[y * width + x] = 1
        }
    }
    return mask
}

/** Paints the masked pixels with the opaque contour color, over whatever the frame had there. */
export function applyOutline(frame: Uint8Array, mask: Uint8Array, color: Rgb): void {
    for (let index = 0; index < mask.length; index++) {
        if (!mask[index]) continue
        const offset = index * 4
        frame[offset] = color.r
        frame[offset + 1] = color.g
        frame[offset + 2] = color.b
        frame[offset + 3] = 255
    }
}

/** Horizontal mirror: column x moves to width − 1 − x (continuous x → width − x). */
export function flipHorizontal(frame: Uint8Array, width: number, height: number): Uint8Array {
    const out = new Uint8Array(frame.length)
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const from = (y * width + x) * 4
            const to = (y * width + (width - 1 - x)) * 4
            out[to] = frame[from]
            out[to + 1] = frame[from + 1]
            out[to + 2] = frame[from + 2]
            out[to + 3] = frame[from + 3]
        }
    }
    return out
}

/**
 * True when a canvas rendered with `margin` pixels around a `frameSize` frame has a visible pixel
 * outside the frame: that art would be cut, partly or entirely, by the 64x64 frame.
 */
export function visibleOutsideFrame(canvas: Uint8Array, frameSize: number, margin: number): boolean {
    const size = frameSize + margin * 2
    if (canvas.length < size * size * 4) throw new Error(`RGBA buffer too small for ${size}x${size}`)
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const inside = x >= margin && y >= margin && x < margin + frameSize && y < margin + frameSize
            if (!inside && canvas[(y * size + x) * 4 + 3] > 0) return true
        }
    }
    return false
}

/** True when a visible pixel touches the frame border (the drawing would be cut by the frame). */
export function borderContact(frame: Uint8Array, width: number, height: number): boolean {
    for (let x = 0; x < width; x++) {
        if (frame[x * 4 + 3] > 0 || frame[((height - 1) * width + x) * 4 + 3] > 0) return true
    }
    for (let y = 0; y < height; y++) {
        if (frame[y * width * 4 + 3] > 0 || frame[(y * width + width - 1) * 4 + 3] > 0) return true
    }
    return false
}
