import type { ArenaDefinition } from "./ArenaDefinition"
import { maximum_characters_in_board } from "../../creature/character/boardLimit"
export const ENCOUNTER_MAX_MONSTERS = 7

const margins = { left: 33, right: 35, top: 67, bottom: 7 }
export const classic: ArenaDefinition = {
    name: "Clássico",
    cols: 5,
    rows: 5,
    enemyRows: 2,
    cellW: 70.48,
    cellH: 66.48,
    margins,
    capacity: { policy: "level", allies: maximum_characters_in_board, enemies: ENCOUNTER_MAX_MONSTERS },
    appearance: { texture: "arena", tileFloor: false },
}
const expanded = { cellW: 64, cellH: 64, margins, appearance: { texture: "arena", tileFloor: true } }
export const arenas: ArenaDefinition[] = [
    classic,
    { ...expanded, name: "Ampliado", cols: 7, rows: 7, enemyRows: 3, capacity: { policy: "fixed", allies: 12, enemies: 9 } },
    { ...expanded, name: "Retangular", cols: 9, rows: 8, enemyRows: 4, capacity: { policy: "fixed", allies: 15, enemies: 12 } },
]
