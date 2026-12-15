import type { Creature } from "../../creature/Creature"

import { periodicTickOffsets } from "../../tools/PeriodicTicks"

export interface StatusEffectParams {
    target: Creature
    user: Creature
    duration: number
    onExpire?: Function
}

/**
 * Timed effect bound to the target's life: it ends with its own duration, the target's death,
 * destruction or reset, or the end of the battle — never with the caster's death.
 * `start` and `expire` are idempotent, so an effect can be cancelled and applied again.
 */
export class StatusEffect {
    target: Creature
    user: Creature
    duration: number
    onAfterExpire?: Function

    totalTimePassed = 0
    private active = false

    constructor(params: StatusEffectParams) {
        this.target = params.target
        this.user = params.user
        this.duration = params.duration
        this.onAfterExpire = params.onExpire
    }

    /** True between `start` and `expire`. */
    get isActive() {
        return this.active
    }

    onApply() {}
    onExpire() {
        if (this.onAfterExpire) {
            this.onAfterExpire()
        }
    }

    /**
     * Advance the effect by the combat (simulated) delta of the frame. Periodic work for
     * the part of the frame that still fits in the effect's lifetime runs first, each pulse at
     * its own instant; the expiration comes after it.
     */
    update(delta: number) {
        if (!this.active) return

        const safeDelta = Number.isFinite(delta) && delta > 0 ? delta : 0
        const frameStart = this.totalTimePassed
        const activeDelta = Math.max(0, Math.min(safeDelta, this.duration - frameStart))

        this.advance(activeDelta)
        this.totalTimePassed = frameStart + safeDelta

        // A pulse may have ended the effect already (for example by killing the target).
        if (this.active && this.totalTimePassed >= this.duration) {
            this.expire()
        }
    }

    /** Whether periodic work may still run this frame. */
    protected get canPulse(): boolean {
        return this.active && this.target.active !== false
    }

    /** Periodic work over the part of the frame that still fits in the effect's lifetime. */
    protected advance(_activeDeltaMs: number): void {}

    /**
     * Runs the pulses of the frame (see `periodicTickOffsets`), keeping the leftover time. While
     * a pulse runs, `totalTimePassed` is the instant it falls on. A pulse that would land on or
     * after the expiration belongs to an effect that already ended, and so do the pulses that
     * follow one that ends the effect (for example by killing the target).
     *
     * @returns the time left over after the pulses, to carry into the next frame.
     */
    protected runPulses(accumulatedMs: number, activeDeltaMs: number, periodMs: number, onPulse: () => void): number {
        const { offsetsMs, remainderMs } = periodicTickOffsets(accumulatedMs, activeDeltaMs, periodMs)
        const frameStart = this.totalTimePassed

        for (const offset of offsetsMs) {
            if (!this.canPulse) break
            const instant = frameStart + offset
            if (instant >= this.duration) break
            this.totalTimePassed = instant
            onPulse()
        }

        return remainderMs
    }

    /** Idempotent: the expiration callbacks run once however many paths end the effect. */
    expire() {
        if (!this.active) return
        this.active = false

        this.target.statusEffects.delete(this)
        this.target.off("died", this.expire, this)
        this.target.off("destroy", this.expire, this)
        this.onExpire()
    }

    /** Ends the effect before its duration; it may be started again later. */
    cancel() {
        this.expire()
    }

    resetDuration() {
        this.totalTimePassed = 0

        if (!this.active) {
            this.start()
        }
    }

    start() {
        if (this.active) return
        this.active = true
        this.totalTimePassed = 0

        this.target.statusEffects.add(this)
        this.onApply()

        this.target.once("died", this.expire, this)
        this.target.once("destroy", this.expire, this)
    }
}
