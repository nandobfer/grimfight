import type { BoardGeometry, BoardCell } from "../character/BoardPlacement"

export function enemyPlacement({ cols, allowedRowStart: rows }: BoardGeometry, preferences: readonly (string | undefined)[]): BoardCell[] {
    if (preferences.length > cols * rows) throw new RangeError("Zona inimiga cheia")
    const lines = Array.from({ length: rows }, (): number[] => [])
    const preferred = preferences.map((p) => (p === "back" ? 0 : p === "middle" ? Math.floor((rows - 1) / 2) : rows - 1))
    const overflow: number[] = []
    // Reserve explicit front/back ranks before the flexible middle and spillover.
    for (const middle of [false, true])
        preferred.forEach((row, i) => {
            if ((preferences[i] === "middle") !== middle) return
            if (lines[row].length < cols) lines[row].push(i)
            else overflow.push(i)
        })
    for (const i of overflow) {
        const [row] = lines
            .map((_, r) => r)
            .filter((r) => lines[r].length < cols)
            .sort((a, b) => Math.abs(a - preferred[i]) - Math.abs(b - preferred[i]))
        lines[row].push(i)
    }
    const result: BoardCell[] = []
    lines.forEach((line, row) =>
        line.forEach((i, j) => {
            result[i] = { row, col: Math.floor((cols - line.length) / 2) + j }
        })
    )
    return result
}
