import { findOpenCell, occupiedCells, type BoardCell, type BoardGeometry, type PlacementUnit } from "./BoardPlacement"

export type PurchaseDestination = { kind: "board"; cell: BoardCell } | { kind: "bench" }

export function automaticDestination(geometry: BoardGeometry, units: readonly PlacementUnit[]): PurchaseDestination {
    const cell = findOpenCell(geometry, occupiedCells(geometry, units))
    return cell ? { kind: 'board', cell } : { kind: 'bench' }
}

interface PurchaseOptions {
    freeAlliedCell: boolean
    boardFull: boolean
    benchFull: boolean
    merge: boolean
}

/** Capacity is the one shown before buying, even if the recruit would raise it. */
export function purchasePlacement(request: PurchaseDestination, options: PurchaseOptions): PurchaseDestination | undefined {
    if (request.kind === "board") {
        if (!options.freeAlliedCell) return
        if (!options.boardFull) return request
    }
    if (options.benchFull && !options.merge) return
    return { kind: "bench" }
}
