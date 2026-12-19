/** Reproduce the old AnimationState clock independently of the rendered clip. */
export class LegacyFrameWindow {
    private accumulator = 0

    constructor(private remaining: number, private readonly frameMs: number) {}

    get active() {
        return this.remaining > 0
    }

    advance(delta: number) {
        this.accumulator += delta
        // Phaser 3.90 uses >= on the first tick and > on catch-up. Repeated
        // subtraction preserves rounding at the last eligible physics step.
        if (this.active && this.accumulator >= this.frameMs) {
            do {
                this.accumulator -= this.frameMs
                this.remaining--
            } while (this.active && this.accumulator > this.frameMs)
        }
    }
}
