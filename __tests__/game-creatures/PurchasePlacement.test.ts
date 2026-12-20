import { expect, it } from "vitest"
import { automaticDestination, purchasePlacement } from "../../src/game/creature/character/PurchasePlacement"

const board = { kind: "board", cell: { col: 0, row: 3 } } as const
const bench = { kind: "bench" } as const
const options = { freeAlliedCell: true, boardFull: false, benchFull: false, merge: false }

it('requests reserve when every allied cell is occupied', () => {
    const grid = { left:0,top:0,cols:1,rows:2,allowedRowStart:1,cellW:10,cellH:10 }
    expect(automaticDestination(grid,[])).toEqual({kind:'board',cell:{col:0,row:1}})
    expect(automaticDestination(grid,[{boardX:5,boardY:15}])).toEqual(bench)
})

it("only redirects an eligible cell on a full board", () => {
    expect(purchasePlacement(board, { ...options, benchFull: true })).toEqual(board)
    expect(purchasePlacement(board, { ...options, boardFull: true })).toEqual(bench)
    for (const boardFull of [false, true]) {
        expect(purchasePlacement(board, { ...options, boardFull, freeAlliedCell: false })).toBeUndefined()
        expect(purchasePlacement(bench, { ...options, boardFull, freeAlliedCell: false })).toEqual(bench)
    }
})

it("applies the same reserve capacity and merge policy to both gestures", () => {
    const full = { ...options, boardFull: true, benchFull: true }
    for (const request of [board, bench]) {
        expect(purchasePlacement(request, full)).toBeUndefined()
        expect(purchasePlacement(request, { ...full, merge: true })).toEqual(bench)
    }
})
