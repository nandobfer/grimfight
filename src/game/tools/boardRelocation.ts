export interface RelocatableBoardUnit {
    boardX: number
    boardY: number
    setPosition(x: number, y: number): unknown
    body?: { reset(x: number, y: number): void } | null
    reset(): void
    onPlacementChange(): void
    refreshStats(): void
}

export interface RelocateOptions {
    /**
     * Reapply items, traits, augments and auras right away. Needed when nothing else refreshes
     * the unit afterwards (e.g. the unit displaced by a swap), because `reset` restores base stats.
     */
    refreshStats: boolean
}

/**
 * Moves a unit to a confirmed board cell and syncs placement-based systems (e.g. Lalatina's aura).
 * Order matters: board coordinates first, then reset, then placement sync, then the optional refresh.
 */
export function relocateBoardUnit(unit: RelocatableBoardUnit, x: number, y: number, options: RelocateOptions) {
    unit.boardX = x
    unit.boardY = y
    unit.setPosition(x, y)
    unit.body?.reset(x, y)
    unit.reset()
    unit.onPlacementChange()
    if (options.refreshStats) unit.refreshStats()
}
