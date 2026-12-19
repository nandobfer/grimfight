// Measured at the first Arcade step: the legacy circle starts 8 world pixels
// above the flight line. Its halfWidth rounds down to zero, even when rotated.
const diameter = 0.2
const top = -8

/** Apply once after the atlas sets the origin and uniform scale. */
export function configureSoulKnife(sprite: Phaser.Physics.Arcade.Sprite) {
    const scale = sprite.scaleX
    sprite.setCircle(diameter / (2 * scale), sprite.displayOriginX, sprite.displayOriginY + top / scale)
}
