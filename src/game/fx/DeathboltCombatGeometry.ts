// Unoffset circle on a centered 128 px frame, measured at the first Arcade step.
const legacyScale = 0.5
const radius = 2 * legacyScale
export const deathboltLaunchOffset = radius - 64 * legacyScale

export function configureDeathbolt(shot: Phaser.Physics.Arcade.Sprite) {
    const localRadius = radius / shot.scaleX
    shot.setCircle(localRadius, shot.displayOriginX - localRadius, shot.displayOriginY - localRadius)
}
