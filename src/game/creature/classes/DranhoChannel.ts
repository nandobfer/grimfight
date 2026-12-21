import { consumePeriodicTicks } from "../../tools/PeriodicTicks"

export const DRANHO_CHANNEL_TICK_MS = 650
export const DRANHO_CHANNEL_SELF_AP_RATIO = 0.28
export const DRANHO_CHANNEL_TEAM_AP_RATIO = 0.28

export function calculateDranhoAlliedAverageAp(alliedAbilityPowers: number[]): number {
    if (alliedAbilityPowers.length === 0) return 0

    const total = alliedAbilityPowers.reduce((sum, abilityPower) => sum + Math.max(0, abilityPower), 0)
    return total / alliedAbilityPowers.length
}

export function calculateDranhoChannelDamage(selfAbilityPower: number, alliedAverageAbilityPower: number, multiplier = 1): number {
    const selfContribution = Math.max(0, selfAbilityPower) * DRANHO_CHANNEL_SELF_AP_RATIO
    const teamContribution = Math.max(0, alliedAverageAbilityPower) * DRANHO_CHANNEL_TEAM_AP_RATIO

    return Math.max(0, (selfContribution + teamContribution) * multiplier)
}

export type DranhoChannelTarget = { active: boolean; canBeTargeted: boolean }

export type DranhoChannelStep<T> = { status: "channeling"; target: T; ticked: boolean } | { status: "lost" }

export type DranhoChannelHooks<T> = {
    dealDamage(target: T): void
    isCurrentTarget(target: T): boolean
    isCasterAlive(): boolean
}

export function isDranhoChannelTargetValid<T extends DranhoChannelTarget>(target?: T | null): target is T {
    return !!target && target.active && target.canBeTargeted
}

/**
 * Owns the channel cadence and target identity. The damage hook may change the
 * world (split, untargetable, death, round end), so the target is revalidated
 * after every tick before anyone draws or keeps channeling on it.
 */
export class DranhoChannelController<T extends DranhoChannelTarget> {
    private channelTarget?: T
    private elapsed = 0
    snapshot(){return this.channelTarget&&{target:this.channelTarget,elapsed:this.elapsed}}
    resume(target:T,elapsed:number){
        this.channelTarget=target
        this.elapsed=elapsed
    }

    get target(): T | undefined {
        return this.channelTarget
    }

    advance(target: T, delta: number, hooks: DranhoChannelHooks<T>): DranhoChannelStep<T> {
        if (!isDranhoChannelTargetValid(target) || !hooks.isCasterAlive()) {
            this.reset()
            return { status: "lost" }
        }

        if (this.channelTarget !== target) {
            this.channelTarget = target
            this.elapsed = 0
        }

        // Every whole tick period of the frame deals its damage, keeping the leftover time, so
        // the tick count depends only on combat time (not on frame rate or game speed).
        const { ticks, remainderMs } = consumePeriodicTicks(this.elapsed, delta, DRANHO_CHANNEL_TICK_MS)
        this.elapsed = remainderMs

        if (ticks === 0) {
            return { status: "channeling", target, ticked: false }
        }

        for (let tick = 0; tick < ticks; tick++) {
            hooks.dealDamage(target)

            if (!hooks.isCasterAlive() || !isDranhoChannelTargetValid(target) || !hooks.isCurrentTarget(target)) {
                this.reset()
                return { status: "lost" }
            }
        }

        return { status: "channeling", target, ticked: true }
    }

    reset(): void {
        this.channelTarget = undefined
        this.elapsed = 0
    }
}
