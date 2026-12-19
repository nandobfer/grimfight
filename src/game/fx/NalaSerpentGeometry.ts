const spacing = 5
const capacity = 64
const point = () => ({ x: 0, y: 0, angle: 0 })

/** World-space samples, ordered from the contact point to the tip. */
export class NalaSerpentGeometry {
    readonly parts = Array.from({ length: 6 }, point)
    private readonly history = Array.from({ length: capacity }, point)
    private newest = 0

    constructor(x: number, y: number, angle: number, private readonly index: number) {
        for (let i = 0; i < capacity; i++) {
            this.history[i].x = x - i * Math.cos(angle)
            this.history[i].y = y - i * Math.sin(angle)
        }
        this.update(x, y, angle, 0)
    }

    update(x: number, y: number, angle: number, elapsed: number) {
        const head = this.parts[0]
        head.x = x
        head.y = y
        head.angle = angle
        let cursor = this.newest
        const last = this.history[cursor]
        // Retain enough arc length even at very high refresh rates. Include the
        // partial step when sampling, but only commit it once it spans half a pixel.
        if (Math.hypot(x - last.x, y - last.y) >= .5) {
            this.newest = (cursor + capacity - 1) % capacity
            this.history[this.newest].x = x
            this.history[this.newest].y = y
        }
        let distance = spacing
        for (let i = 1; i < this.parts.length; i++) {
            let back = this.history[cursor]
            let length = Math.hypot(x - back.x, y - back.y)
            while (length < distance) {
                distance -= length
                x = back.x
                y = back.y
                cursor = (cursor + 1) % capacity
                back = this.history[cursor]
                length = Math.hypot(x - back.x, y - back.y)
            }
            const dx = (x - back.x) / length, dy = (y - back.y) / length
            const wave = Math.sin(elapsed * .025 + this.index * 2.4 - i * 1.16) * Math.min(3, i * 1.25)
            this.parts[i].x = x - dx * distance - dy * wave
            this.parts[i].y = y - dy * distance + dx * wave
            distance += spacing
        }
        for (let i = 1; i < this.parts.length; i++) {
            const front = this.parts[i - 1], back = this.parts[i + 1] ?? this.parts[i]
            this.parts[i].angle = Math.atan2(front.y - back.y, front.x - back.x)
        }
    }
}
