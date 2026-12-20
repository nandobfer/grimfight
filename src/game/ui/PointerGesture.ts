import { clientToCanvas } from "../systems/Arena/ArenaProjection"
import { CANCEL_EVENT_TYPES } from "../creature/character/DragEnd"

export function canvasPoint(scene: Phaser.Scene, e: Pick<MouseEvent, "clientX" | "clientY">) {
    return clientToCanvas(e, scene.game.canvas.getBoundingClientRect(), scene.scale.width, scene.scale.height)
}
export function moved(e: PointerEvent, start: { x: number; y: number }) {
    return Math.hypot(e.clientX - start.x, e.clientY - start.y) >= (e.pointerType === "touch" ? 10 : 6)
}
export function interruptions(cancel: (e: Event) => void, options: AddEventListenerOptions) {
    for (const type of CANCEL_EVENT_TYPES) (type === "visibilitychange" ? document : window).addEventListener(type, cancel, options)
}
export function release(target: Element, id: number) {
    if (target.hasPointerCapture(id)) target.releasePointerCapture(id)
}
