/** World-space rectangle centered at (dx, dy) relative to the cast point. Apply after visual scaling. */
export function applyCombatBounds(sprite: Phaser.Physics.Arcade.Sprite, bounds: { width: number; height: number; dx: number; dy: number }) {
    const { width, height, dx, dy } = bounds
    sprite.setSize(width / sprite.scaleX, height / sprite.scaleY)
    sprite.setOffset(sprite.displayOriginX + (dx - width / 2) / sprite.scaleX, sprite.displayOriginY + (dy - height / 2) / sprite.scaleY)
}
