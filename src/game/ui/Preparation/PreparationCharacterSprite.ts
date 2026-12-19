import { CreatureVisualRegistry } from "../../creature/visual/CreatureVisualRegistry"
import { JsonAtlasCreatureVisualDefinition } from "../../creature/visual/JsonAtlasCreatureVisualDefinition"
import { ShapeshiftCreatureVisualDefinition } from "../../creature/visual/ShapeshiftCreatureVisualDefinition"
import { creatureAnimationKey } from "../../creature/visual/CreatureAnimationLibrary"

export class PreparationCharacterSprite extends Phaser.GameObjects.Sprite {
    private readonly identifier: string
    walk(dx: number, dy: number) {
        const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up"
        this.play({ key: creatureAnimationKey(this.identifier, "walking", dir), repeat: -1 })
    }
    rest() {
        this.play({ key: creatureAnimationKey(this.identifier, "idle", "down"), repeat: -1 })
    }
    constructor(scene: Phaser.Scene, name: string, x: number, y: number, size: number, phase: number) {
        const visual = CreatureVisualRegistry.get(name)
        const base = visual instanceof ShapeshiftCreatureVisualDefinition ? visual.main : visual
        if (!(base instanceof JsonAtlasCreatureVisualDefinition)) throw Error(`Missing rig: ${name}`)
        const data = base.registerClips(scene, name, true)
        super(scene, x, y, base.textureKey, base.initialFrame)
        this.identifier = name
        this.setOrigin(0.5, (data.meta?.feet?.y ?? 56) / 64).setScale(size / 64)
        scene.add.existing(this)
        this.play({ key: creatureAnimationKey(name, "idle", "down"), repeat: -1 }).anims.setProgress((phase * 0.381966) % 1)
    }
}
