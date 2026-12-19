// Arcade interceptors see the original circle at the top left of the unrotated
// 64 × 80 texture. Enemy sweeps and wall projection use separate geometry.
export function configureDarkCleave(sprite: Phaser.Physics.Arcade.Sprite) {
    const scale = sprite.scaleX
    sprite.setCircle(2 / scale, sprite.displayOriginX - 35 / scale, sprite.displayOriginY - 40 / scale)
}
