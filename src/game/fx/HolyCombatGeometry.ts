import type { Projectile } from "../objects/Projectile/Projectile"
import { applyCombatBounds } from "./CombatGeometry"

// First Arcade step of the 128 px legacy sheet, independently of the wake and spin.
export function configureHolyShield(sprite: Phaser.Physics.Arcade.Sprite) {
    applyCombatBounds(sprite, { width: 5.44, height: 5.44, dx: 0, dy: 0 })
}

const HOLYBOLT_VISUAL_SCALE = 0.5
const HOLYBOLT_DIAMETER = 1.4

/** Apply after atlas density compensation. Arcade floors this circle's half-width
 * to zero, so its contact center sits exactly at the sprite's display origin. */
export function configureHolybolt(sprite: Phaser.Physics.Arcade.Sprite) {
    const scale = sprite.scaleX * HOLYBOLT_VISUAL_SCALE
    sprite.setScale(scale)
    sprite.setCircle(HOLYBOLT_DIAMETER / (2 * scale), sprite.displayOriginX, sprite.displayOriginY)
}

/** A ricochet can already have moved the sprite to its next launch point.
 * Apply the pending displacement to Arcade's snapshot of the incoming flight. */
export function projectileContactPosition(shot: Projectile) {
    const { body } = shot
    if (shot.damageType !== "holy" || !body?.prevFrame) return shot
    const origin = body.transform as Phaser.Types.Math.Vector2Like
    return {
        x: origin.x + (body.position.x - body.prevFrame.x),
        y: origin.y + (body.position.y - body.prevFrame.y),
    }
}
