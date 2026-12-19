import { LegacyFrameWindow } from "./LegacyFrameWindow"

// Former nine-frame clip at 15 fps, independent of smoke duration.
const LEGACY_FRAMES = 9
const LEGACY_FRAME_MS = 1000 / 15
export const EXPLOSION_WINDOW_MS = LEGACY_FRAMES * LEGACY_FRAME_MS
export class ExplosionDamageWindow<T> extends LegacyFrameWindow {
    private readonly hit = new Set<T>()
    constructor() {
        super(LEGACY_FRAMES, LEGACY_FRAME_MS)
    }
    accept(enemy: T, primary: T) {
        if (!this.active || enemy === primary || this.hit.has(enemy)) return false
        this.hit.add(enemy)
        return true
    }
}
