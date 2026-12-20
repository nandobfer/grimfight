import { describe, expect, it } from "vitest"
import {
    BoardGeometry,
    cellKey,
    cellToCenter,
    confirmedCell,
    findOpenCell,
    isAllowedCell,
    normalizePlacements,
    planDrop,
    playerCellOrder,
    worldToCell,
} from "../../src/game/creature/character/BoardPlacement"

// Synthetic board: the expectations below are derived from the helper itself.
const geometry: BoardGeometry = { left: 40, top: 30, cellW: 20, cellH: 25, cols: 5, rows: 6, allowedRowStart: 3 }

const allowedCells = playerCellOrder(geometry)
const center = (col: number, row: number) => cellToCenter(geometry, { col, row })
const enemyRowCenter = center(0, geometry.allowedRowStart - 1)

function expectAllowedAndUnique(cells: Array<{ col: number; row: number } | null>) {
    const keys = new Set<string>()
    for (const cell of cells) {
        expect(cell).not.toBeNull()
        expect(isAllowedCell(geometry, cell!)).toBe(true)
        keys.add(cellKey(cell!))
    }
    expect(keys.size).toBe(cells.length)
}

describe("board geometry", () => {
    it('fills the back line from the center, right before left, then advances', () => {
        expect(allowedCells.slice(0,6).map(cellKey)).toEqual(['2:5','3:5','1:5','4:5','0:5','2:4'])
    })
    it("maps cell centers back to their own cell and rejects points outside the grid", () => {
        for (const cell of allowedCells) {
            const point = cellToCenter(geometry, cell)
            expect(worldToCell(geometry, point.x, point.y)).toEqual(cell)
        }

        expect(worldToCell(geometry, geometry.left - 1, geometry.top + 1)).toBeNull()
        expect(worldToCell(geometry, 0, 0)).toBeNull()
        expect(worldToCell(geometry, Number.NaN, geometry.top)).toBeNull()
    })

    it("hands out every allowed cell once, back row first and centered columns", () => {
        expect(allowedCells).toHaveLength(geometry.cols * (geometry.rows - geometry.allowedRowStart))
        expectAllowedAndUnique(allowedCells)
        expect(allowedCells[0].row).toBe(geometry.rows - 1)
        expect(allowedCells[0].col).toBe(Math.floor((geometry.cols - 1) / 2))
    })

    it("has no confirmed cell for unset, corner or enemy-row coordinates", () => {
        expect(confirmedCell(geometry, 0, 0)).toBeNull()
        expect(confirmedCell(geometry, -1000, -1000)).toBeNull()
        expect(confirmedCell(geometry, 1, 1)).toBeNull()
        expect(confirmedCell(geometry, enemyRowCenter.x, enemyRowCenter.y)).toBeNull()
    })

    it("reports a full board instead of falling back to the corner", () => {
        const occupied = new Set(allowedCells.map(cellKey))
        expect(findOpenCell(geometry, occupied)).toBeNull()
    })
})

describe("normalizePlacements", () => {
    it("keeps the first valid unit and moves invalid, enemy-row and shared positions to free cells", () => {
        const kept = center(1, geometry.rows - 1)
        const units = [
            { boardX: kept.x, boardY: kept.y },
            { boardX: kept.x, boardY: kept.y }, // shared cell
            { boardX: 0, boardY: 0 }, // never placed / corner
            { boardX: enemyRowCenter.x, boardY: enemyRowCenter.y }, // forbidden row
            { boardX: -1000, boardY: -1000 }, // outside the grid
        ]

        const placements = normalizePlacements(units, geometry)

        expect(placements[0].moved).toBe(false)
        expect(placements[0].position).toEqual(kept)
        expect(placements.slice(1).every((placement) => placement.moved)).toBe(true)
        expectAllowedAndUnique(placements.map((placement) => placement.cell))
        for (const placement of placements) {
            expect(placement.position).toEqual(cellToCenter(geometry, placement.cell!))
        }
    })

    it("is stable: normalizing the result changes nothing", () => {
        const units = [{ boardX: 0, boardY: 0 }, { boardX: 0, boardY: 0 }, { boardX: enemyRowCenter.x, boardY: enemyRowCenter.y }]
        const first = normalizePlacements(units, geometry)
        const again = normalizePlacements(
            first.map((placement) => ({ boardX: placement.position!.x, boardY: placement.position!.y })),
            geometry
        )
        expect(again.every((placement) => !placement.moved)).toBe(true)
    })

    it("leaves units without a cell when the board is out of room", () => {
        const units = [...allowedCells, allowedCells[0]].map((cell) => {
            const point = cellToCenter(geometry, cell)
            return { boardX: point.x, boardY: point.y }
        })
        const placements = normalizePlacements(units, geometry)

        expect(placements[placements.length - 1]).toEqual({ cell: null, position: null, moved: false })
        expectAllowedAndUnique(placements.slice(0, -1).map((placement) => placement.cell))
    })
})

describe("planDrop", () => {
    const target = allowedCells[0]
    const targetPoint = cellToCenter(geometry, target)
    const previousCell = allowedCells[1]
    const base = {
        geometry,
        x: targetPoint.x,
        y: targetPoint.y,
        previousCell,
        occupied: false,
        fromBench: false,
        boardCount: 1,
        maxBoardIfAdded: 2,
        maxBoardIfReplaced: 2,
    }

    it("rejects drops outside the grid or on a forbidden row", () => {
        expect(planDrop({ ...base, x: geometry.left - 1, y: geometry.top - 1 }).kind).toBe("reject")
        expect(planDrop({ ...base, x: enemyRowCenter.x, y: enemyRowCenter.y }).kind).toBe("reject")
    })

    it("moves board units to free cells or their own cell", () => {
        expect(planDrop(base)).toEqual({ kind: "move", cell: target })
        expect(planDrop({ ...base, previousCell: target, occupied: true })).toEqual({ kind: "move", cell: target })
    })

    it("swaps only when the dragged unit has a confirmed cell", () => {
        expect(planDrop({ ...base, occupied: true })).toEqual({ kind: "swap", cell: target, previousCell })
        expect(planDrop({ ...base, occupied: true, previousCell: null })).toEqual({ kind: "reject", reason: "no-previous-cell" })
    })

    it("validates capacity for bench drops before any side effect", () => {
        const fromBench = { ...base, fromBench: true, previousCell: null }
        const max = base.maxBoardIfAdded
        expect(planDrop({ ...fromBench, boardCount: max })).toEqual({ kind: "reject", reason: "board-full" })
        expect(planDrop({ ...fromBench, boardCount: max - 1 })).toEqual({ kind: "move", cell: target })
        expect(planDrop({ ...fromBench, occupied: true, boardCount: max })).toEqual({ kind: "benchOccupant", cell: target })
    })

    it("rejects a bench swap whose resulting composition allows fewer units than are on the board", () => {
        // Replacing the unit that grants the current limit lowers it below the unit count.
        const boardCount = base.maxBoardIfAdded
        const swap = { ...base, fromBench: true, previousCell: null, occupied: true, boardCount }

        expect(planDrop({ ...swap, maxBoardIfReplaced: boardCount - 1 })).toEqual({ kind: "reject", reason: "board-full" })
        expect(planDrop({ ...swap, maxBoardIfReplaced: boardCount })).toEqual({ kind: "benchOccupant", cell: target })
    })
})
