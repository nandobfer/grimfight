import type { Creature } from "../creature/Creature"
import type { Game } from "../scenes/Game"
import { eggSlots } from "./AntonioInfestationGeometry"
import { antonioVisuals } from "./visual/EffectVisualRegistry"
import { FxLifecycle } from "./FxLifecycle"

type Egg = { sprite: Phaser.GameObjects.Sprite; scale: number }

/** One post-physics attachment pass for all hosts of a single Antonio. */
export class AntonioInfestationFx {
    private readonly nests = new Map<Creature, Egg[]>()
    private readonly shells = new Map<Phaser.GameObjects.Sprite, number>()
    private splitLimit: number = eggSlots.length
    private readonly lifetime: FxLifecycle

    constructor(private readonly scene: Game) {
        this.lifetime = new FxLifecycle(scene.events, () => this.destroy())
        this.lifetime.start()
        this.lifetime.addDisposer(() => scene.events.off("postupdate", this.follow))
        const unregister = scene.graphicsQuality?.register({
            applyGraphicsProfile: ({ particles }) => {
                this.splitLimit = Math.max(1, Math.round(eggSlots.length * particles.quantityScale))
                // Keep the first slots of each burst; never replay a consumed egg on upgrade.
                for (const [shell, slot] of this.shells) if (slot >= this.splitLimit) shell.destroy()
            },
        })
        if (unregister) this.lifetime.addDisposer(unregister)
    }

    show(target: Creature, count: number) {
        if (!this.nests.size) this.scene.events.on("postupdate", this.follow)
        const eggs = this.nests.get(target) ?? []
        this.nests.set(target, eggs)
        const visual = antonioVisuals.egg
        while (eggs.length < Math.min(count, eggSlots.length)) {
            const sprite = this.scene.add.sprite(target.x, target.y, visual.textureKey, visual.firstFrame)
            const key = visual.createAnimation(sprite)
            sprite.play({ key, startFrame: (eggs.length * 5) % this.scene.anims.get(key).frames.length })
            this.scene.perRoundFx.add(sprite)
            eggs.push({ sprite, scale: sprite.scaleX })
        }
        const density = eggs.length / eggSlots.length
        for (const { sprite } of eggs) {
            if (!sprite.active) continue
            sprite.setAlpha(0.88 + density * 0.12)
            sprite.anims.timeScale = 1 + density * 0.55
        }
        this.position(eggs, target)
    }

    private readonly follow = () => this.nests.forEach(this.position)

    private readonly position = (eggs: Egg[], target: Creature) => {
        const scale = Math.max(0.8, Math.abs(target.scaleX))
        for (let i = 0; i < eggs.length; i++) {
            const { sprite, scale: base } = eggs[i]
            if (!sprite.active) continue
            const [dx, dy] = eggSlots[i]
            sprite.setPosition(target.x + dx * scale, target.y + dy * scale).setScale(base * scale)
            if (sprite.depth !== target.depth + 8) sprite.setDepth(target.depth + 8)
        }
    }

    remove(target: Creature, hatch = false) {
        const eggs = this.nests.get(target)
        if (!eggs) return
        this.nests.delete(target)
        if (!this.nests.size) this.scene.events.off("postupdate", this.follow)
        if (hatch) this.position(eggs, target)
        for (const [slot, { sprite, scale }] of eggs.entries()) {
            if (hatch && sprite.active && slot < this.splitLimit) this.split(sprite, sprite.scaleX / scale, slot)
            if (sprite.scene) sprite.destroy()
        }
    }

    private split(egg: Phaser.GameObjects.Sprite, scale: number, slot: number) {
        const visual = antonioVisuals.hatch
        const shell = this.scene.add.sprite(egg.x, egg.y, visual.textureKey, visual.firstFrame)
        const key = visual.createAnimation(shell)
        shell.setDepth(egg.depth).setScale(shell.scaleX * scale)
        this.scene.perRoundFx.add(shell)
        this.shells.set(shell, slot)
        shell.once("destroy", () => this.shells.delete(shell))
        shell.once("animationcomplete", () => shell.destroy())
        shell.once("animationstop", () => shell.destroy())
        shell.play(key)
    }

    destroy() {
        this.lifetime.release()
        for (const target of this.nests.keys()) this.remove(target)
        for (const shell of this.shells.keys()) shell.destroy()
    }
}
