import "./skeletonRuntime"
import { Game } from "../../src/game/scenes/Game"
import { vi } from "vitest"
import * as blood from "../../src/game/fx/Blood"
import { createCombatArena } from "./combatArena"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import type { Knight } from "../../src/game/creature/classes/Maximus"
export { legion } from "../../src/game/systems/FallenLegion/FallenLegionRules"

class LegionImage {
    key = ""
    x = 0
    y = 0
    depth = NaN
    alpha = 0
    visible = false
    destroy = vi.fn(() => { this.visible = false })
    setTexture(key: string) { this.key = key; return this }
    setPosition(x: number, y: number) { this.x = x; this.y = y; return this }
    setDepth(depth: number) { this.depth = depth; return this }
    setAlpha(alpha: number) { this.alpha = alpha; return this }
    setVisible(visible: boolean) { this.visible = visible; return this }
    setRotation() { return this }
    setScale() { return this }
    setFlipX() { return this }
}

export function legionImages(scene: Game) {
    const images: LegionImage[] = []
    Object.assign(scene, { textures: { exists: () => true } })
    Object.assign(scene.add, { image() {
        const image = new LegionImage()
        images.push(image)
        return image
    } })
    return { images, visible: (kind: string) => images.filter(i => i.visible && i.key === `legion-${kind}`) }
}
/** Run damage text and normal-hit dispatch, recording only the rendering endpoints. */
export function feedback(scene: Game) {
    const layers: { value: string; x: number; y: number; visible: boolean }[] = []
    Object.assign(scene, { onHitFx: Game.prototype.onHitFx })
    Object.assign(scene.add, {
        text: () => ({
            setOrigin() { return this },
            setShadow() { return this },
            setScale() { return this },
            setBlendMode() { return this },
            value: "",
            setText(value: string) { this.value = value },
        }),
        container: (_x: number, _y: number, [, front]: { value: string }[]) => ({
            visible: false,
            setVisible(show: boolean) { this.visible = show; return this },
            setDepth() { return this },
            setAlpha() { return this },
            setScale() { return this },
            setRotation() { return this },
            setPosition(x: number, y: number) {
                layers.push({ value: front.value, x, y, visible: this.visible })
                return this
            },
        }),
    })
    return { layers, particles: vi.spyOn(blood, "burstParticles").mockImplementation(() => {}) }
}
export function arena() {
    const { scene, addPlayer, addEnemy, frame, playAnimation } = createCombatArena()
    const u = addPlayer(CharacterRegistry.create("maximus", scene, "hero"), 200, 200) as Knight
    const t = addEnemy(MonsterRegistry.create("armored_skeleton", scene), 244, 224)
    u.target = t
    const l = u.legion
    const enemy = (x: number, y: number) => addEnemy(MonsterRegistry.create("armored_skeleton", scene), x, y)
    return { u, t, l, scene, frame, playAnimation, enemy, cast: () => u.gainMana(u.maxMana), hit: (amount = u.shield) => u.takeDamage(amount, t, "true") }
}
