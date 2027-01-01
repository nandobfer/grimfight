import {
    cellKey,
    confirmedCell,
    isAllowedCell,
    occupiedCells,
    playerCellOrder,
    type BoardCell,
    type BoardGeometry,
    type PlacementUnit,
} from "./BoardPlacement"

export type Formation = [BoardCell, BoardCell]

export function readFormation(value: unknown): Formation | undefined {
    if (Array.isArray(value) && value.length === 2 && value.every((c) => Number.isInteger(c?.row) && Number.isInteger(c?.col)))
        return value.map(({ col, row }) => ({ col, row })) as Formation
}

export function formationFor(
    g: BoardGeometry,
    units: readonly PlacementUnit[],
    center: BoardCell,
    previous?: Formation,
): Formation | undefined {
    const occupied = occupiedCells(g, units)
    occupied.add(cellKey(center))
    const free = (c: BoardCell) => isAllowedCell(g, c) && !occupied.has(cellKey(c))
    const distance = (c: BoardCell) => (center.row - c.row) ** 2 + (center.col - c.col) ** 2
    const choices = playerCellOrder(g)
        .filter(free)
        .sort((a, b) => distance(a) - distance(b))
    if (choices.length < 2) return
    const result = [previous?.[0], previous?.[1]].map((c) => {
        if (!c || !free(c)) return
        occupied.add(cellKey(c))
        return c
    })
    return result.map((c) => {
        const cell = c ?? choices.find(free)!
        occupied.add(cellKey(cell))
        return cell
    }) as Formation
}

export function confirmedFormation(g: BoardGeometry, units: PlacementUnit[]) {
    return readFormation(units.map((u) => confirmedCell(g, u.boardX, u.boardY)))
}
