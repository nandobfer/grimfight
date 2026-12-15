import type { Creature } from "../../creature/Creature"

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

    update(delta: number) {
        if (!this.active) return

        this.totalTimePassed += delta
        if (this.totalTimePassed >= this.duration) {
            this.expire()
            return
        }
    }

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
