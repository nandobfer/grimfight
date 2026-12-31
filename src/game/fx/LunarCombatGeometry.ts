import type { Projectile } from "../objects/Projectile/Projectile"

export function lunarBody(width: number, height: number, extent: number, radius: number) {
    const scale = extent / width,
        r = radius / scale
    return { scale, r, x: width / 2 - r, y: height / 2 - r }
}
export function configureShot(p: Projectile, kind: "arrow" | "orb" | "arcane") {
    // The 40-unit canvas includes transparent padding around the 28-unit shaft or 20-unit orb.
    const visible = kind === "arrow" ? 24 : kind === "orb" ? 16 : 20
    const extent = visible * 40 / (kind === "orb" ? 20 : 28)
    const { scale, r, x, y } = lunarBody(p.width, p.height, extent, kind === "orb" ? 3 : 2)
    p.setScale(scale).setCircle(r, x, y)
    p.body.updateFromGameObject()
}
