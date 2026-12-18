// World-space bounds measured before the rig migration. Offsets are relative to the cast point.
export const fireballBounds = { width: 8.7465, height: 5.6175, dx: 0, dy: 0 }
export const explosionBounds = { width: 55.3, height: 52, dx: -41.475, dy: -39 }

export function applyFireBounds(sprite: Phaser.Physics.Arcade.Sprite, bounds: typeof fireballBounds) {
    const { width, height, dx, dy } = bounds
    sprite.setSize(width / sprite.scaleX, height / sprite.scaleY)
    sprite.setOffset(sprite.displayOriginX + (dx - width / 2) / sprite.scaleX, sprite.displayOriginY + (dy - height / 2) / sprite.scaleY)
}
