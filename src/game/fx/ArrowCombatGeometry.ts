// Arcade world measurements at the first physics step, relative to the launch line.
// Arcade rounds halfWidth down to zero for both circles. Never center on the trimmed art.
const variants = {
    basic: { size: 1, diameter: 0.2, top: -8 },
    piercing: { size: 3, diameter: 0.6, top: -24 },
}
export type ArrowVariant = keyof typeof variants

/** Called once, after the atlas has applied its native scale and anchor. */
export function configureArrow(sprite: Phaser.Physics.Arcade.Sprite, variant: ArrowVariant) {
    const { size, diameter, top } = variants[variant]
    const scale = sprite.scaleX * size
    sprite.setScale(scale)
    sprite.setCircle(diameter / (2 * scale), sprite.displayOriginX, sprite.displayOriginY + top / scale)
}
