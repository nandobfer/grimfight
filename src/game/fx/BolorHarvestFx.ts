import type { Creature } from "../creature/Creature"
import { bolorVisuals } from "./visual/EffectVisualRegistry"

/** All motion is baked into the atlas; no damage callbacks or traveling entities. */
export function bloom(u: Creature, phase: "pulse" | "burst" | "return", end?: Creature) {
    if (!u.visible || (end && !end.visible)) return
    const { scene, x } = u,
        y = u.y - 12 * Math.abs(u.scaleX),
        v = bolorVisuals[phase]
    const s = scene.add.sprite(x, y, v.textureKey, v.firstFrame)
    scene.perRoundFx.add(s)
    s.cameraFilter = u.cameraFilter | (end?.cameraFilter ?? 0)
    s.setDepth(u.depth + 7)
    const key = v.createAnimation(s)
    if (end) {
        const dx = end.x - x,
            dy = end.y - 12 * Math.abs(end.scaleX) - y
        s.setPosition(x + dx / 2, y + dy / 2)
            .setRotation(Math.atan2(dy, dx))
            .setScale(Math.hypot(dx, dy) / 140, 0.5)
    }
    s.once("animationcomplete", () => s.destroy())
    s.once("animationstop", () => s.destroy())
    s.play(key)
}
