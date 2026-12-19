/** Legacy 128px sheet at 0.35: the uncentered circle starts at (-22.4,-22.4).
 * Arcade floors its half width to zero. Keep the offset in world axes even on turns. */
export function configureHolybolt(sprite: Phaser.Physics.Arcade.Sprite) {
    const scale = sprite.scaleX
    sprite.setCircle(0.7 / scale, sprite.displayOriginX - 22.4 / scale, sprite.displayOriginY - 22.4 / scale)
}
