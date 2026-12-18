import { cellToCenter, confirmedCell, playerCellOrder, PlacementUnit, BoardGeometry } from "../../creature/character/BoardPlacement"
import { calculateMaxCharactersInBoard } from "../../creature/character/boardLimit"
import type { ArenaGeometry } from "./ArenaGeometry"

export function transition<T extends PlacementUnit & { level: number }>(source: BoardGeometry, target: ArenaGeometry, units: T[], enemies: number) {
    const { capacity } = target.definition
    const max = calculateMaxCharactersInBoard(Math.max(0, ...units.map((u) => u.level)), capacity)
    if (units.length > max || enemies > capacity.enemies)
        throw new RangeError(`Limite: ${max} aliados e ${capacity.enemies} inimigos. Formação: ${units.length} e ${enemies}.`)
    const board = target.grid
    const free = playerCellOrder(board)
    const desired = units.map((u) => {
        const old = confirmedCell(source, u.boardX, u.boardY)
        if (!old) throw new RangeError("Posição de origem inválida")
        return { col: old.col + Math.floor((board.cols - source.cols) / 2), row: old.row + board.rows - source.rows }
    })
    const reserved = desired.map(({ row, col }) => {
        const index = free.findIndex((c) => c.row === row && c.col === col)
        return index < 0 ? undefined : free.splice(index, 1)[0]
    })
    return units.map((unit, i) => {
        const { col, row } = desired[i]
        const distance = (c: (typeof desired)[number]) => Math.abs(c.col - col) + Math.abs(c.row - row)
        const cell = reserved[i] ?? free.sort((a, b) => distance(a) - distance(b)).shift()!
        const { x, y } = cellToCenter(board, cell)
        return { ...unit, boardX: x, boardY: y }
    })
}
