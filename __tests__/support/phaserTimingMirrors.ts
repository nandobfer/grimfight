import { createRequire } from "node:module"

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
    /** Numeric properties tweened on each target, from their value when the tween starts. */
    targets: Record<string, number>[]
    props: Record<string, { from: number[]; to: number }>
    ease: (v: number) => number
}

/** The subset of a Phaser tween config the game uses for gameplay tweens (Creature.dashTo). */
export interface MirrorTweenConfig {
    targets: object | object[]
    duration: number
    ease?: string
    onComplete?: () => void
    [prop: string]: unknown
}

/**
 * The installed Phaser's own ease map (math/easing/EaseMap.js, plain functions with no engine
 * dependency), so mirrored tweens interpolate exactly like Phaser's TweenData.
 */
export const PHASER_EASES = createRequire(import.meta.url)("phaser/src/math/easing/EaseMap.js") as Record<string, (v: number) => number>

const TWEEN_CONFIG_KEYS = new Set(["targets", "duration", "ease", "onComplete", "repeat", "yoyo", "delay"])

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

    add(config: number | MirrorTweenConfig, onComplete?: () => void): MirrorTween {
        if (typeof config === "number") config = { targets: [], duration: config, onComplete }
        const targets = (Array.isArray(config.targets) ? config.targets : [config.targets]) as Record<string, number>[]
        const props: MirrorTween["props"] = {}
        for (const [key, value] of Object.entries(config)) {
            if (TWEEN_CONFIG_KEYS.has(key) || typeof value !== "number") continue
            const from = targets.map((target) => target[key])
            // Phaser reads numeric start values; a non-numeric one means the double lacks the property.
            if (from.some((start) => typeof start !== "number" || !Number.isFinite(start))) {
                throw new Error(`tween target has no numeric "${key}"`)
            }
            props[key] = { from, to: value }
        }
        const ease = PHASER_EASES[config.ease ?? "Linear"]
        if (!ease) throw new Error(`unknown Phaser ease: ${config.ease}`)
        const tween: MirrorTween = { durationMs: config.duration, elapsedMs: 0, done: false, onComplete: config.onComplete, targets, props, ease }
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
            // TweenData.update: elapsed is clamped to the duration and the eased value is applied as is.
            // A property tween (not a number tween) is NOT forced to its end value on completion.
            tween.elapsedMs = Math.min(tween.durationMs, tween.elapsedMs + delta * this.timeScale)
            const value = tween.ease(Math.min(1, Math.max(0, tween.elapsedMs / tween.durationMs)))
            for (const [key, { from, to }] of Object.entries(tween.props)) {
                tween.targets.forEach((target, index) => (target[key] = from[index] + (to - from[index]) * value))
            }
            if (tween.elapsedMs >= tween.durationMs) {
                tween.done = true
                tween.onComplete?.()
            }
        }
    }
}
