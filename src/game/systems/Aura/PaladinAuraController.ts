import { PaladinPlacement, resolvePaladinAuraSync } from "./PaladinAuraSync"

/** Unit that can receive or lose an aura's bonuses. */
export interface PaladinAuraUnit {
    active: boolean
    refreshStats(): void
}

/** Aura shape the controller needs; `PaladinAura` implements it. */
export interface ControlledPaladinAura<U extends PaladinAuraUnit> {
    placement: PaladinPlacement
    announce(creatures: U[]): void
    dismissFx(): void
}

/** View of the caster's current team. */
export interface PaladinAuraTeam<A, U extends PaladinAuraUnit> {
    hasAura(aura: A): boolean
    addAura(aura: A): void
    removeAura(aura: A): void
    refreshAllStats(): void
    /** Active main members that receive the visual announcement. */
    members(): U[]
    /** Every main member, used to drop bonuses when the caster leaves. */
    allMembers(): U[]
}

export interface ScheduledTask {
    cancel(): void
}

export interface PaladinAuraHost<A, U extends PaladinAuraUnit> {
    readonly self: U
    getTeam(): PaladinAuraTeam<A, U> | undefined
    getConfirmedPlacement(): PaladinPlacement | null
    getGameState(): "idle" | "fighting"
    createAura(placement: PaladinPlacement): A
    /** Runs `task` after the current synchronous flow (team assembled and positioned). */
    schedule(task: () => void): ScheduledTask
    /** Whether allies may be recalculated now (scene running, not hydrating a save). */
    canRefreshAllies(): boolean
}

/**
 * Owns a paladin's placement-based team aura: idempotent sync with the confirmed row,
 * bonus refresh, a single deferred visual announcement and full release.
 */
export class PaladinAuraController<A extends ControlledPaladinAura<U>, U extends PaladinAuraUnit> {
    aura?: A
    private pendingAnnouncement?: ScheduledTask

    constructor(private readonly host: PaladinAuraHost<A, U>) {}

    get activePlacement(): PaladinPlacement | null {
        return this.aura?.placement ?? null
    }

    sync() {
        const team = this.host.getTeam()
        if (!team) return { kind: "keep" } as const

        const decision = resolvePaladinAuraSync({
            placement: this.host.getConfirmedPlacement(),
            activePlacement: this.activePlacement,
            registeredInTeam: !!this.aura && team.hasAura(this.aura),
            state: this.host.getGameState(),
        })

        if (decision.kind === "remove") {
            this.release(false)
            team.refreshAllStats()
        } else if (decision.kind === "activate") {
            this.activate(team, decision.placement)
        }

        return decision
    }

    private activate(team: PaladinAuraTeam<A, U>, placement: PaladinPlacement) {
        this.release(false)

        const aura = this.host.createAura(placement)
        this.aura = aura
        team.addAura(aura)
        team.refreshAllStats()

        // announced once the current flow ends, so every ally is already in the team and on its cell
        this.pendingAnnouncement = this.host.schedule(() => {
            this.pendingAnnouncement = undefined
            if (this.aura !== aura) return
            const currentTeam = this.host.getTeam()
            if (!currentTeam || !currentTeam.hasAura(aura)) return
            aura.announce(currentTeam.members())
        })
    }

    /** Removes the owned aura (pending announcement, FX, team registration). On destroy, allies drop its bonuses. */
    release(destroying: boolean) {
        this.pendingAnnouncement?.cancel()
        this.pendingAnnouncement = undefined

        const aura = this.aura
        if (!aura) return

        this.aura = undefined
        aura.dismissFx()

        const team = this.host.getTeam()
        if (!team) return

        team.removeAura(aura)

        if (!destroying || !this.host.canRefreshAllies()) return

        for (const ally of team.allMembers()) {
            if (ally !== this.host.self && ally.active) ally.refreshStats()
        }
    }
}
