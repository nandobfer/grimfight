import type { Rect, Point } from "../../systems/Items/InventoryBagLayout"
import type { ChestAnimation } from "../../systems/Arena/ChestAnimation"

export function panelFrame(g: Phaser.GameObjects.Graphics, r: Rect) {
    g.fillStyle(0x1e1712, 0.94).fillRoundedRect(r.x, r.y, r.width, r.height, 10)
    g.lineStyle(2, 0xb08a4a, 0.9).strokeRoundedRect(r.x, r.y, r.width, r.height, 10)
}
export function slotFrame(g: Phaser.GameObjects.Graphics, r: Rect, occupied: boolean) {
    g.fillStyle(0x2b2218, 0.9).fillRoundedRect(r.x, r.y, r.width, r.height, 6)
    g.lineStyle(1, 0x6b5636, occupied ? 0.8 : 0.35).strokeRoundedRect(r.x, r.y, r.width, r.height, 6)
}
export function chestFrame(
    image: Phaser.GameObjects.Image,
    frames: readonly string[],
    lid: ChestAnimation,
    ms: number,
    open: boolean,
    pending: boolean,
) {
    lid.tick(ms, open, pending)
    if (image.frame.name !== frames[lid.index]) image.setFrame(frames[lid.index])
}
export const flightDuration = 380
export function itemFlight(image: Phaser.GameObjects.Image, from: Point, to: Point, elapsed: number) {
    const t = Math.min(1, elapsed / flightDuration) ** 3
    image.setPosition(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t)
}
export const refusal = { yoyo: true, duration: 95, alpha: 0.6 }
