import type { Game } from "../../scenes/Game"
import type { GraphicsProfile } from "../Graphics/GraphicsQuality"
import type { compose } from "./ArenaComposition"
import { ATMOSPHERE_FRAMES } from "./ArenaTheme"

export class ArenaAtmosphere {
    private sprites: { sprite: Phaser.GameObjects.Sprite; dust: boolean }[] = []
    constructor(scene: Game, plan: ReturnType<typeof compose>) {
        const key = plan.theme.id
        try {
            for (const p of plan.effects) {
                const animation = key + ":" + p.frame
                if (!scene.anims.exists(animation)) {
                    const frames = Array.from({ length: ATMOSPHERE_FRAMES }, (_, i) => ({ key, frame: p.frame + i }))
                    scene.anims.create({ key: animation, frames, frameRate: p.frame === "dust" ? 6 : 9, repeat: -1 })
                }
                const sprite = scene.add
                    .sprite(p.x, p.y, key, p.frame + p.phase)
                    .setOrigin(0)
                    .setDisplaySize(p.w, p.h)
                    .setDepth(-1.8)
                this.sprites.push({ sprite, dust: p.frame === "dust" })
                sprite.play({ key: animation, startFrame: p.phase })
            }
        } catch (e) {
            this.dispose()
            throw e
        }
    }
    applyGraphicsProfile(profile: GraphicsProfile) {
        const { speed, motes } = profile.arena
        let count = 0
        for (const { sprite, dust } of this.sprites) {
            const visible = !dust || count++ % 4 < motes
            sprite.setVisible(visible).setActive(visible && speed > 0)
            sprite.anims.timeScale = speed
        }
    }
    dispose() {
        for (const { sprite } of this.sprites) sprite.destroy()
        this.sprites = []
    }
}
