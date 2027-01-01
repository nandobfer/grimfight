/** World-space contact stays at the shaft's anchor, independent of the trimmed trail. */
export function configureCassioBolt(bolt: Phaser.Physics.Arcade.Sprite) {
    const radius = 2 / bolt.scaleX
    bolt.setCircle(radius, bolt.displayOriginX - radius, bolt.displayOriginY - radius)
}
