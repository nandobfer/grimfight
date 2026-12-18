// Former nine-frame clip at 15 fps, independent of smoke duration.
const LEGACY_FRAMES = 9
const LEGACY_FRAME_MS = 1000 / 15
export const EXPLOSION_WINDOW_MS = LEGACY_FRAMES * LEGACY_FRAME_MS
export class ExplosionDamageWindow<T> {
    private remaining = LEGACY_FRAMES
    private accumulator = 0
    private readonly hit = new Set<T>()
    get active() {
        return this.remaining > 0
    }
    advance(delta: number) {
        this.accumulator += delta
        // Phaser 3.90 AnimationState.update: >= on the first tick, > on catch-up.
        // Repeated subtraction matters: thirty 20 ms steps still leave frame 9 active.
        if (this.accumulator >= LEGACY_FRAME_MS && this.active) {
            do {
                this.accumulator -= LEGACY_FRAME_MS
                this.remaining--
            } while (this.active && this.accumulator > LEGACY_FRAME_MS)
        }
    }
    accept(enemy: T, primary: T) {
        if (!this.active || enemy === primary || this.hit.has(enemy)) return false
        this.hit.add(enemy)
        return true
    }
}
