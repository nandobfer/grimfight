interface Point {
    x: number
    y: number
}

/** All strands start and end on the units. Their normal displacement shrinks
 * with the span so even a nearly coincident pair has a forward tangent. */
export class RenewingMistGeometry {
    readonly start = { x: 0, y: 0 }
    readonly end = { x: 0, y: 0 }
    private dx = 0
    private dy = 0
    private nx = 0
    private ny = 0
    private phase = 0
    private amplitude = 0

    update(from: Point, to: Point, ms: number) {
        this.start.x = from.x
        this.start.y = from.y - 18
        this.end.x = to.x
        this.end.y = to.y - 18
        this.dx = this.end.x - this.start.x
        this.dy = this.end.y - this.start.y
        const length = Math.hypot(this.dx, this.dy)
        this.nx = -this.dy / (length || 1)
        this.ny = this.dx / (length || 1)
        this.amplitude = Math.min(15, length * 0.14)
        this.phase = ms * 0.005
    }

    sample(out: Point, t: number, strand = 0) {
        const bend =
            4 * t * (1 - t) * this.amplitude * (0.75 + 0.16 * Math.sin(this.phase - 5 * t) + strand * 0.54 * Math.cos(7 * t - this.phase))
        out.x = this.start.x + this.dx * t + this.nx * bend
        out.y = this.start.y + this.dy * t + this.ny * bend
    }
}
