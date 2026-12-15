import {
    ControlledPaladinAura,
    PaladinAuraController,
    PaladinAuraTeam,
} from "../../src/game/systems/Aura/PaladinAuraController"
import { PaladinPlacement } from "../../src/game/systems/Aura/PaladinAuraSync"

/**
 * Phaser-free harness that runs the real PaladinAuraController (and the real board relocation
 * helper in tests) over fake units whose stats are rebuilt from base on reset and from the
 * team's auras on refresh, mirroring Creature.reset/refreshStats.
 */

/** Rows of the fake board, mapped to bands like Grid.getBandForRow on the player side. */
export const ROW_Y: Record<PaladinPlacement, number> = { front: 100, middle: 200, back: 300 }

export function bandOf(boardY: number): PaladinPlacement | null {
    const entry = (Object.entries(ROW_Y) as Array<[PaladinPlacement, number]>).find(([, y]) => y === boardY)
    return entry ? entry[0] : null
}

export class FakeAura implements ControlledPaladinAura<FakeUnit> {
    announcements: FakeUnit[][] = []
    liveFx = 0
    cleanedUnits: FakeUnit[] = []

    constructor(
        public placement: PaladinPlacement,
        public bonus: number
    ) {}

    applyModifier(unit: FakeUnit) {
        unit.bonusFrom.set(this, this.bonus)
    }

    cleanup(unit: FakeUnit) {
        this.cleanedUnits.push(unit)
    }

    announce(creatures: FakeUnit[]) {
        this.announcements.push([...creatures])
        this.liveFx += creatures.length
    }

    dismissFx() {
        this.liveFx = 0
    }
}

export class FakeUnit {
    active = true
    boardX = 0
    boardY = 0
    x = -1000
    y = -1000
    body = null
    calls: string[] = []
    bonusFrom = new Map<FakeAura, number>()
    team?: FakeTeam

    constructor(public readonly name: string) {}

    get bonus() {
        let total = 0
        for (const value of this.bonusFrom.values()) total += value
        return total
    }

    setPosition(x: number, y: number) {
        this.x = x
        this.y = y
    }

    reset() {
        this.calls.push("reset")
        this.bonusFrom.clear()
    }

    refreshStats() {
        this.calls.push("refreshStats")
        this.reset()
        this.team?.auras.forEach((aura) => aura.applyModifier(this))
    }

    onPlacementChange() {
        this.calls.push("onPlacementChange")
    }
}

export class FakeTeam {
    auras = new Set<FakeAura>()
    members: FakeUnit[] = []
    refreshes = 0

    /** Mirrors CreatureGroup.add: assigns the team, then syncs placement. */
    add(unit: FakeUnit) {
        this.members.push(unit)
        unit.team = this
        unit.onPlacementChange()
    }

    remove(unit: FakeUnit) {
        this.members = this.members.filter((member) => member !== unit)
    }

    addAura(aura: FakeAura) {
        this.auras.add(aura)
    }

    /** Mirrors CreatureGroup.removeAura: cleans every child, then forgets the aura. */
    removeAura(aura: FakeAura) {
        if (!this.auras.has(aura)) return
        this.members.forEach((member) => aura.cleanup(member))
        this.auras.delete(aura)
    }

    refreshAllStats() {
        this.refreshes += 1
        this.members.forEach((member) => member.refreshStats())
    }
}

export class FakeScheduler {
    private queue: Array<{ task: () => void; cancelled: boolean }> = []

    schedule = (task: () => void) => {
        const entry = { task, cancelled: false }
        this.queue.push(entry)
        return { cancel: () => (entry.cancelled = true) }
    }

    get pending() {
        return this.queue.filter((entry) => !entry.cancelled).length
    }

    flush() {
        const queue = this.queue
        this.queue = []
        queue.filter((entry) => !entry.cancelled).forEach((entry) => entry.task())
    }
}

export const AURA_BONUS: Record<PaladinPlacement, number> = { front: 1, middle: 2, back: 3 }

export class FakePaladin extends FakeUnit {
    world = { state: "idle" as "idle" | "fighting", canRefreshAllies: true }
    createdAuras: FakeAura[] = []
    readonly controller: PaladinAuraController<FakeAura, FakeUnit>

    constructor(public readonly scheduler: FakeScheduler) {
        super("paladin")
        this.controller = new PaladinAuraController<FakeAura, FakeUnit>({
            self: this,
            getTeam: () => this.teamView(),
            getConfirmedPlacement: () => (this.boardX > 0 && this.boardY > 0 ? bandOf(this.boardY) : null),
            getGameState: () => this.world.state,
            createAura: (placement) => {
                const aura = new FakeAura(placement, AURA_BONUS[placement])
                this.createdAuras.push(aura)
                return aura
            },
            schedule: scheduler.schedule,
            canRefreshAllies: () => this.world.canRefreshAllies,
        })
    }

    /** The vow follows the active aura's row, as in Lalatina.castAbility. */
    get vow() {
        return this.controller.activePlacement
    }

    override onPlacementChange() {
        super.onPlacementChange()
        this.controller.sync()
    }

    /** Mirrors the destroy hook: releases the aura, then leaves the team. */
    destroy() {
        this.controller.release(true)
        this.active = false
        this.team?.remove(this)
    }

    private teamView(): PaladinAuraTeam<FakeAura, FakeUnit> | undefined {
        const team = this.team
        if (!team) return undefined
        return {
            hasAura: (aura) => team.auras.has(aura),
            addAura: (aura) => team.addAura(aura),
            removeAura: (aura) => team.removeAura(aura),
            refreshAllStats: () => team.refreshAllStats(),
            members: () => team.members.filter((member) => member.active),
            allMembers: () => [...team.members],
        }
    }
}

export function place(unit: FakeUnit, col: number, row: PaladinPlacement) {
    unit.boardX = (col + 1) * 64
    unit.boardY = ROW_Y[row]
}
