import { ArenaGeometry } from "../Arena/ArenaGeometry"
import { classic } from "../Arena/ArenaPresets"
import type { Rect } from "./AdventureTypes"

export const room = new ArenaGeometry({
    ...classic,
    cols: 32,
    rows: 22,
    cellW: 64,
    cellH: 64,
    margins: { top: 0, left: 0, right: 0, bottom: 0 },
})
export const floor = { x: room.bounds.left, y: room.bounds.top, width: room.grid.cols * 64, height: room.grid.rows * 64 }
export const entry = { x: 480, y: 800 }
export const formation = [
    ["skeleton", 866, 800],
    ["skeleton", 1260, 754],
    ["skeleton", 1290, 812],
    ["skeleton_archer", 1810, 800],
] as const
export const cover: Rect[] = [
    { x: 690, y: 423, width: 240, height: 88 },
    { x: 690, y: 1080, width: 240, height: 88 },
    { x: 1100, y: 260, width: 96, height: 184 },
    { x: 1100, y: 1160, width: 96, height: 184 },
    { x: 1500, y: 576, width: 96, height: 184 },
    { x: 1500, y: 906, width: 96, height: 184 },
    { x: 1780, y: 405, width: 240, height: 88 },
    { x: 1780, y: 1160, width: 240, height: 88 },
]
