import type { Creature } from "../creature/Creature"
import { Lifetime } from "../tools/Lifetime"
import { bolorVisuals } from "./visual/EffectVisualRegistry"

export class BolorInfestationFx {
    private static readonly hosts = new WeakMap<Phaser.GameObjects.Sprite, Creature>()

    // The scene may reveal and capture before the mark's postupdate runs.
    static canCapture(sprite: Phaser.GameObjects.Sprite, cameraId: number) {
        const host = this.hosts.get(sprite)
        return !host || (host.active && host.visible && !(host.cameraFilter & cameraId))
    }

    private readonly caps: Phaser.GameObjects.Sprite[] = []
    private size = 1
    constructor(
        private host: Creature,
        life: Lifetime,
    ) {
        life.on(host.scene.events, "postupdate", this.follow)
        life.add(() => {
            for (const s of this.caps) if (s.scene) s.destroy()
        })
    }
    grow(count: number) {
        const { scene, x, y } = this.host
        const v = bolorVisuals.cap
        const stage = Math.log2(count)
        this.size = 0.49 + (0.39 * stage) / (stage + 2)
        while (this.caps.length < Math.min(3, 1 + Math.floor(stage))) {
            const s = scene.add.sprite(x, y, v.textureKey, v.firstFrame)
            BolorInfestationFx.hosts.set(s, this.host)
            scene.perRoundFx.add(s)
            s.play(v.createAnimation(s))
            this.caps.push(s)
        }
        this.follow()
    }
    private readonly follow = () => {
        const u = this.host,
            k = Math.abs(u.scaleX)
        this.caps.forEach((s, i) => {
            if (!s.active) return
            s.cameraFilter = u.cameraFilter
            s.setVisible(u.visible && u.active).setDepth(u.depth + 6)
            s.setPosition(u.x + (i === 1 ? 13 : -13) * k, u.y + (i === 2 ? -4 : -15) * k)
                .setScale((k * this.size) / 2)
                .setRotation(i === 1 ? 0.4 : -0.4)
            s.anims.timeScale = 2 * this.size
        })
    }
}
