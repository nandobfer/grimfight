import type { ArenaGeometry } from "./ArenaGeometry"
import type { BoardPoint } from "../../creature/character/BoardPlacement"

type Rect = { width: number; height: number; left: number; top: number }
export function clientToCanvas(point: Pick<MouseEvent,'clientX'|'clientY'>, rect: Rect, width: number, height: number) {
    return { x: (point.clientX - rect.left) * width / rect.width, y: (point.clientY - rect.top) * height / rect.height }
}
export function canvasToClient(point: BoardPoint, rect: Rect, width: number, height: number) {
    return { x: rect.left + (point.x * rect.width) / width, y: rect.top + (point.y * rect.height) / height }
}

export function frameArena(camera: Phaser.Cameras.Scene2D.Camera, arena: ArenaGeometry, availableHeight: number) {
    const zoom = Math.min(1, camera.width / (arena.width + 40), availableHeight / arena.height)
    const bottom = (camera.height + zoom * arena.height) / 2
    camera.setZoom(zoom).centerOn(arena.x, arena.y + Math.max(0, bottom - availableHeight) / zoom)
}
