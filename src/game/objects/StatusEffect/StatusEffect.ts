import type { Creature } from "../../creature/Creature"

export interface StatusEffectParams {
    target: Creature
    user: Creature
    duration: number
    onExpire?: Function
}

export class StatusEffect {
    target: Creature
    user: Creature
    duration: number
    onAfterExpire?: Function

    totalTimePassed = 0
    /** Set once the effect expired (by time, death or destruction); cleared when it starts again. */
    protected ended = false

    constructor(params: StatusEffectParams) {
        this.target = params.target
        this.user = params.user
        this.duration = params.duration
        this.onAfterExpire = params.onExpire
    }

    onApply() {}
    onExpire() {
        if (this.onAfterExpire) {
            this.onAfterExpire()
        }
    }

    /**
     * Advance the effect by the combat (simulated) delta of the frame. Periodic work for
     * the part of the frame that still fits in the effect's lifetime runs first, so the
     * final pulse is never lost; the expiration comes after it.
     */
    update(delta: number) {
        const safeDelta = Number.isFinite(delta) && delta > 0 ? delta : 0
        const activeDelta = Math.max(0, Math.min(safeDelta, this.duration - this.totalTimePassed))

        this.totalTimePassed += safeDelta
        this.advance(activeDelta)

        // A pulse may have ended the effect already (for example by killing the target).
        if (!this.ended && this.totalTimePassed >= this.duration) {
            this.expire()
        }
    }

    /** Whether periodic work may still run this frame. */
    protected get canPulse(): boolean {
        return !this.ended && this.target.active !== false
    }

    /** Periodic work over the part of the frame that still fits in the effect's lifetime. */
    protected advance(_activeDeltaMs: number): void {}

    /** Idempotent: the expiration callbacks run once however many paths end the effect. */
    expire() {
        if (this.ended) return
        this.ended = true
        this.target.statusEffects.delete(this)
        this.target.off("died", this.expire, this)
        this.target.off("destroy", this.expire, this)
        this.onExpire()
    }

    resetDuration() {
        this.totalTimePassed = 0

        if (!this.target.statusEffects.has(this)) {
            this.start()
        }
    }

    start() {
        this.ended = false
        this.target.statusEffects.add(this)
        this.onApply()

        this.target.once("died", this.expire, this)
        this.target.once("destroy", this.expire, this)
    }
}
