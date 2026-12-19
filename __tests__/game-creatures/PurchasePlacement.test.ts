import { expect, it } from "vitest"
import { purchasePlacement } from "../../src/game/creature/character/PurchasePlacement"

const board = { kind: "board", cell: { col: 0, row: 3 } } as const
const bench = { kind: "bench" } as const
const options = { freeAlliedCell: true, boardFull: false, benchFull: false, merge: false }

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
