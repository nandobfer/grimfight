import { ArenaDefinition, validateArena } from "./ArenaDefinition"
import type { BoardGeometry } from "../../creature/character/BoardPlacement"

export class ArenaGeometry {
    readonly grid: BoardGeometry
    readonly width: number
    readonly height: number
    readonly x: number
    readonly y: number
    readonly bounds
    readonly gridBounds
    readonly walls
    constructor(readonly definition: ArenaDefinition) {
        validateArena(definition)
        const { cols, rows, cellW, cellH, enemyRows, margins: m } = definition
        this.width = cols * cellW + m.left + m.right + 194
        this.height = rows * cellH + m.top + m.bottom + 208
        this.x = Math.max(384, this.width / 2)
        this.y = Math.max(384, this.height / 2)
        const left = this.x - this.width / 2 + 97,
            top = this.y - this.height / 2 + 93
        this.bounds = { left, top, right: this.x + this.width / 2 - 97, bottom: this.y + this.height / 2 - 115 }
        const thickness = 50,
            half = thickness / 2
        this.walls = [
            { x: this.x, y: top - half, width: this.width, height: thickness },
            { x: this.x, y: this.bounds.bottom + half, width: this.width, height: thickness },
            { x: left - half, y: this.y, width: thickness, height: this.height },
            { x: this.bounds.right + half, y: this.y, width: thickness, height: this.height },
        ]
        this.grid = { cols, rows, cellW, cellH, left: left + m.left, top: top + m.top, allowedRowStart: enemyRows }
        this.gridBounds = { left: this.grid.left, top: this.grid.top, right: this.grid.left + cols * cellW, bottom: this.grid.top + rows * cellH }
    }

    band(row: number, side: "player" | "enemy"): "front" | "middle" | "back" | null {
        const { rows, enemyRows } = this.definition
        if (row < 0 || row >= rows || row < enemyRows !== (side === "enemy")) return null
        if (row === (side === "player" ? enemyRows : enemyRows - 1)) return "front"
        return row === 0 || row === rows - 1 ? "back" : "middle"
    }
}
