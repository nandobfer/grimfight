/**
 * Line-for-line mirrors of the two Phaser 3.90 timing loops the combat clock has to stay in
 * sync with. Phaser itself cannot run in Node (no canvas/window), so tests drive these
 * mirrors instead; `CombatTimingTransitions.test.ts` reads the installed Phaser sources and
 * fails if the mirrored contract changes.
 */

export interface MirrorBody {
    position: number
    velocity: number
}

/**
 * Arcade `World.update`: the raw frame delta goes into `_elapsed`, which is consumed in
 * steps of `_frameTimeMS * timeScale` raw ms. `msPerFrame` is read once, at the start of
 * the call; colliders run inside each step (so a lethal hit happens mid-loop).
 */
export class ArcadeWorldMirror {
    readonly fps = 60
    readonly _frameTimeMS = 1000 / this.fps
    timeScale = 1
    _elapsed = 0
    steps = 0
    stepsLastFrame = 0
    readonly bodies: MirrorBody[] = []
    /** Collision callbacks, run once per step after bodies move. */
    readonly colliders: (() => void)[] = []

    addBody(velocity: number): MirrorBody {
        const body = { position: 0, velocity }
        this.bodies.push(body)
        return body
    }

    update(_time: number, delta: number) {
        const msPerFrame = this._frameTimeMS * this.timeScale
        this._elapsed += delta
        this.stepsLastFrame = 0
        while (this._elapsed >= msPerFrame) {
            this._elapsed -= msPerFrame
            this.step()
        }
    }

    private step() {
        this.steps++
        this.stepsLastFrame++
        for (const body of this.bodies) body.position += body.velocity * (this._frameTimeMS / 1000)
        for (const collider of [...this.colliders]) collider()
    }

    /** Physics time simulated so far, including the pending fraction of a step. */
    get simulatedMs() {
        return this.steps * this._frameTimeMS + this._elapsed / this.timeScale
    }
}

export interface MirrorTween {
    durationMs: number
    elapsedMs: number
    done: boolean
    onComplete?: () => void
}

/**
 * TweenManager.getDelta/step: the manager measures its own delta with `Date.now()` (here an
 * injected clock) against `prevTime`/`startTime`, with lag smoothing, and every tween
 * advances by that delta times the manager's `timeScale`.
 */
export class TweenManagerMirror {
    startTime: number
    prevTime: number
    time = 0
    nextTime: number
    readonly maxLag = 500
    readonly lagSkip = 33
    readonly gap = 1000 / 240
    timeScale = 1
    progressMs = 0
    readonly tweens: MirrorTween[] = []

    constructor(private readonly now: () => number = () => Date.now()) {
        this.startTime = now()
        this.prevTime = this.startTime
        this.nextTime = this.gap
    }

    add(durationMs: number, onComplete?: () => void): MirrorTween {
        const tween = { durationMs, elapsedMs: 0, done: false, onComplete }
        this.tweens.push(tween)
        return tween
    }

    update() {
        const elapsed = this.now() - this.prevTime
        if (elapsed > this.maxLag) this.startTime += elapsed - this.lagSkip
        this.prevTime += elapsed
        let time = this.prevTime - this.startTime
        const overlap = time - this.nextTime
        let delta = time - this.time * 1000
        if (overlap > 0) {
            time /= 1000
            this.time = time
            this.nextTime += overlap + (overlap >= this.gap ? 4 : this.gap - overlap)
        } else {
            delta = 0
        }
        if (delta <= 0) return

        this.progressMs += delta * this.timeScale
        for (const tween of this.tweens) {
            if (tween.done) continue
            tween.elapsedMs += delta * this.timeScale
            if (tween.elapsedMs >= tween.durationMs) {
                tween.done = true
                tween.onComplete?.()
            }
        }
    }
}
