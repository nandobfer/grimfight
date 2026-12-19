// wind2: centered 192 px frame, unoffset radius 2, scale 0.5. Arcade
// placed the center at (-47,-47) relative to the sampled launch point.
const radius = 2 * 0.5
export const windRazorLaunchOffset = radius - (192 * 0.5) / 2

export function configureWindRazor(orb: Phaser.Physics.Arcade.Sprite) {
    const r = radius / orb.scaleX
    orb.setCircle(r, orb.displayOriginX - r, orb.displayOriginY - r)
}
