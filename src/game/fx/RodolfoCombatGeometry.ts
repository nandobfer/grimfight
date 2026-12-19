import type { Projectile } from "../objects/Projectile/Projectile"

/** Arcade floors halfWidth after scaling. The old circle started at the texture's top left. */
export function waterBody(orb: Projectile, scale: number) {
    const pixel = orb.scaleX * scale
    const anchorX = orb.displayOriginX,
        anchorY = orb.displayOriginY
    const edge = 10 * scale,
        radius = 6 * scale
    const shift = (edge - Math.floor(radius)) / pixel
    orb.setScale(pixel).setCircle(radius / pixel)
    // Inverse-rotate the art correction; Arcade offsets stay axis-aligned.
    return (angle: number) => {
        const c = Math.cos(angle),
            s = Math.sin(angle)
        const x = anchorX + shift * (c + s),
            y = anchorY + shift * (c - s)
        orb.setDisplayOrigin(x, y).setOffset(x - edge / pixel, y - edge / pixel)
    }
}

export function drillBody(drill: Projectile) {
    const pixel = drill.scaleX
    // Original setSize centered a 52x20 box on 48x32 before moving the pivot to 10%.
    drill.setSize(52 / pixel, 20 / pixel)
    drill.setOffset(drill.displayOriginX - 6.8 / pixel, drill.displayOriginY - 10 / pixel)
}
