// Pure board geometry and placement rules for the player side of the grid.
// No Phaser here: Grid, PlayerTeam and the scene bridges feed plain numbers in
// and apply the decisions, so every path validates cells the same way.

export interface BoardGeometry {
    left: number
    top: number
    cellW: number
    cellH: number
    cols: number
    rows: number
    /** First row (from the top) where player units may stand. */
    allowedRowStart: number
}

export interface BoardCell {
    col: number
    row: number
}

export interface BoardPoint {
    x: number
    y: number
}

export interface PlacementUnit {
    boardX: number
    boardY: number
}

export interface Placement {
    /** Final cell, or null when the board has no free allowed cell left. */
    cell: BoardCell | null
    /** Center of the final cell, or null when no cell could be assigned. */
    position: BoardPoint | null
    /** True when the unit's confirmed board coordinates must change. */
    moved: boolean
}

export type DropPlan =
    | { kind: "reject"; reason: "outside" | "board-full" | "no-previous-cell" }
    | { kind: "move"; cell: BoardCell }
    | { kind: "swap"; cell: BoardCell; previousCell: BoardCell }
    | { kind: "benchOccupant"; cell: BoardCell }

export interface DropRequest {
    geometry: BoardGeometry
    x: number
    y: number
    /** Confirmed cell of the dragged unit; null for units coming from the bench. */
    previousCell: BoardCell | null
    /** Whether another unit already stands on the target cell. */
    occupied: boolean
    fromBench: boolean
    boardCount: number
    /** Board limit if the unit is added without replacing anyone. */
    maxBoardIfAdded: number
    /** Board limit if the unit replaces the occupant (only used for bench drops on an occupied cell). */
    maxBoardIfReplaced: number
}

const POSITION_TOLERANCE = 0.01

export function worldToCell(geometry: BoardGeometry, x: number, y: number): BoardCell | null {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null
    const col = Math.floor((x - geometry.left) / geometry.cellW)
    const row = Math.floor((y - geometry.top) / geometry.cellH)
    if (col < 0 || row < 0 || col >= geometry.cols || row >= geometry.rows) return null
    return { col, row }
}

export function cellToCenter(geometry: BoardGeometry, cell: BoardCell): BoardPoint {
    return {
        x: geometry.left + (cell.col + 0.5) * geometry.cellW,
        y: geometry.top + (cell.row + 0.5) * geometry.cellH,
    }
}

export function isAllowedCell(geometry: BoardGeometry, cell: BoardCell): boolean {
    return cell.col >= 0 && cell.col < geometry.cols && cell.row >= geometry.allowedRowStart && cell.row < geometry.rows
}

/** Allowed player cell under a world point, or null. */
export function allowedCellAt(geometry: BoardGeometry, x: number, y: number): BoardCell | null {
    const cell = worldToCell(geometry, x, y)
    return cell && isAllowedCell(geometry, cell) ? cell : null
}

/** Allowed cell of confirmed board coordinates; unset (non-positive) coordinates have no cell. */
export function confirmedCell(geometry: BoardGeometry, boardX: number, boardY: number): BoardCell | null {
    if (!(boardX > 0 && boardY > 0)) return null
    return allowedCellAt(geometry, boardX, boardY)
}

export function cellKey(cell: BoardCell): string {
    return `${cell.col}:${cell.row}`
}

export function sameCell(a: BoardCell | null, b: BoardCell | null): boolean {
    return Boolean(a && b && a.col === b.col && a.row === b.row)
}

function centeredColumns(count: number): number[] {
    if (count <= 0) return []
    const mid = Math.floor((count - 1) / 2)
    const order = [mid]
    for (let distance = 1; order.length < count; distance++) {
        if (mid + distance < count) order.push(mid + distance)
        if (mid - distance >= 0) order.push(mid - distance)
    }
    return order
}

/** Order in which free cells are handed out: back row first, columns from the center outwards. */
export function playerCellOrder(geometry: BoardGeometry): BoardCell[] {
    const columns = centeredColumns(geometry.cols)
    const cells: BoardCell[] = []
    for (let row = geometry.rows - 1; row >= Math.max(0, geometry.allowedRowStart); row--) {
        for (const col of columns) cells.push({ col, row })
    }
    return cells
}

export function occupiedCells(geometry: BoardGeometry, units: readonly PlacementUnit[], skip?: PlacementUnit) {
    const occupied = new Set<string>()
    for (const unit of units) {
        if (unit === skip) continue
        const cell = confirmedCell(geometry, unit.boardX, unit.boardY)
        if (cell) occupied.add(cellKey(cell))
    }
    return occupied
}

export function findOpenCell(geometry: BoardGeometry, occupied: ReadonlySet<string>): BoardCell | null {
    return playerCellOrder(geometry).find((cell) => !occupied.has(cellKey(cell))) ?? null
}

function samePoint(unit: PlacementUnit, point: BoardPoint) {
    return Math.abs(unit.boardX - point.x) <= POSITION_TOLERANCE && Math.abs(unit.boardY - point.y) <= POSITION_TOLERANCE
}

/**
 * Final placement for every unit, aligned with the input order. The first unit holding a
 * valid allowed cell keeps it; units outside the grid, on a forbidden row or sharing a
 * cell are moved to the next free cell.
 */
export function normalizePlacements(units: readonly PlacementUnit[], geometry: BoardGeometry): Placement[] {
    const occupied = new Set<string>()
    const kept: Array<BoardCell | null> = units.map((unit) => {
        const cell = confirmedCell(geometry, unit.boardX, unit.boardY)
        if (!cell || occupied.has(cellKey(cell))) return null
        occupied.add(cellKey(cell))
        return cell
    })

    return units.map((unit, index) => {
        let cell = kept[index]
        if (!cell) {
            cell = findOpenCell(geometry, occupied)
            if (cell) occupied.add(cellKey(cell))
        }
        if (!cell) return { cell: null, position: null, moved: false }

        const position = cellToCenter(geometry, cell)
        return { cell, position, moved: !samePoint(unit, position) }
    })
}

/** Decides what a drop does before anything on the board changes. */
export function planDrop(request: DropRequest): DropPlan {
    const cell = allowedCellAt(request.geometry, request.x, request.y)
    if (!cell) return { kind: "reject", reason: "outside" }

    if (request.fromBench) {
        if (request.occupied) {
            // Same unit count, but the resulting composition may allow fewer units.
            if (request.boardCount > request.maxBoardIfReplaced) return { kind: "reject", reason: "board-full" }
            return { kind: "benchOccupant", cell }
        }
        if (request.boardCount + 1 > request.maxBoardIfAdded) return { kind: "reject", reason: "board-full" }
        return { kind: "move", cell }
    }

    if (sameCell(cell, request.previousCell)) return { kind: "move", cell }
    if (!request.occupied) return { kind: "move", cell }
    if (!request.previousCell) return { kind: "reject", reason: "no-previous-cell" }
    return { kind: "swap", cell, previousCell: request.previousCell }
}
