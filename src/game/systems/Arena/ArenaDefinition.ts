export interface ArenaCapacity {
    policy: "level" | "fixed"
    allies: number
    enemies: number
}

export type ArenaSizeId = "classic" | "expanded" | "rectangular"

export interface ArenaDefinition {
    id: ArenaSizeId
    name: string
    cols: number
    rows: number
    enemyRows: number
    cellW: number
    cellH: number
    margins: { left: number; right: number; top: number; bottom: number }
    capacity: ArenaCapacity
    counter: "center" | "above"
}

export function validateArena(d: ArenaDefinition) {
    const { allies, enemies, policy } = d.capacity
    const positive = [d.cols, d.rows, d.enemyRows, allies, enemies].every((n) => Number.isSafeInteger(n) && n > 0)
    if (!positive || !["fixed", "level"].includes(policy) || allies > (d.rows - d.enemyRows) * d.cols || enemies > d.enemyRows * d.cols)
        throw new RangeError("Zonas ou limites incompatíveis com a arena")
    const { left, right, top, bottom } = d.margins
    if (
        ![left, right, top, bottom].every((n) => Number.isFinite(n) && n >= 0) ||
        ![d.cellW, d.cellH, d.cols * d.cellW + left + right, d.rows * d.cellH + top + bottom].every((n) => Number.isFinite(n) && n > 0)
    )
        throw new RangeError("Dimensões inválidas da arena")
}
