import { LegacyFrameWindow } from "./LegacyFrameWindow"

// Frame 1 was already on screen when playback started. Frame 24 queued a clock call.
const intervals = 24 - 1
const frameMs = 1000 / 15

export class ExplosivePumpkinTiming {
    private readonly fuse = new LegacyFrameWindow(intervals, frameMs)
    private readonly legacyClip = new LegacyFrameWindow(26, frameMs)
    private elapsed = 0

    get elapsedMs() { return this.elapsed }

    get progress() {
        return Math.min(1, this.elapsed / (intervals * frameMs))
    }

    advance(delta: number): "waiting" | "arm" | "discard" {
        if (!this.fuse.active) return "waiting"
        this.elapsed += delta
        this.fuse.advance(delta)
        this.legacyClip.advance(delta)
        // Completing the clip in this same update cancelled frame 24's deferred call.
        if (!this.legacyClip.active) return "discard"
        return this.fuse.active ? "waiting" : "arm"
    }
}
