import sharp from "sharp"
export type Relief = (key: string, x: number, y: number, alpha: number) => number
// Derivatives in texture coordinates; Phaser lights use a bottom-up Y axis.
export async function normalPage(png: Buffer, json: string, relief: Relief) {
    const {
        data,
        info: { width, height },
    } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    const out = Buffer.alloc(data.length)
    const frames: Record<string, { frame: { x: number; y: number; w: number; h: number } }> = JSON.parse(json).frames
    for (const [
        key,
        {
            frame: { x, y, w, h },
        },
    ] of Object.entries(frames)) {
        const z = new Float32Array(w * h)
        for (let j = 0; j < h; j++)
            for (let i = 0; i < w; i++)
                z[j * w + i] = relief(key, (i + 0.5) / w, (j + 0.5) / h, data[((y + j) * width + x + i) * 4 + 3] / 255)
        for (let j = 0; j < h; j++)
            for (let i = 0; i < w; i++) {
                const k = j * w + i,
                    p = ((y + j) * width + x + i) * 4
                const dx = z[i ? k - 1 : k] - z[i < w - 1 ? k + 1 : k],
                    dy = z[j < h - 1 ? k + w : k] - z[j ? k - w : k],
                    f = 127 / Math.hypot(dx, dy, 1)
                out[p] = Math.round(128 + dx * f)
                out[p + 1] = Math.round(128 + dy * f)
                out[p + 2] = Math.round(128 + f)
                out[p + 3] = data[p + 3]
            }
    }
    return sharp(out, { raw: { width, height, channels: 4 } })
        .png()
        .toBuffer()
}
