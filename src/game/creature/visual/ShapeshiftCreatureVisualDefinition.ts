import type { Creature } from "../Creature"
import { CreatureVisualDefinition } from "./CreatureVisualDefinition"

/**
 * Visual of a creature that switches textures while it plays (GRI-56: Helyna's bear and jaguar
 * forms). It owns every texture of the creature: the main visual under the creature name and one
 * visual per form under the form key (`druid_bear-idle-down`). The forms always come from the same
 * choice as the main visual (rig atlas or legacy sheet), so the reversal switches them together.
 */
export class ShapeshiftCreatureVisualDefinition extends CreatureVisualDefinition {
    readonly textureKey: string
    override readonly initialFrame?: string | number
    readonly main: CreatureVisualDefinition
    readonly forms: readonly CreatureVisualDefinition[]

    constructor(main: CreatureVisualDefinition, forms: readonly CreatureVisualDefinition[]) {
        super()
        this.main = main
        this.forms = forms
        this.textureKey = main.textureKey
        this.initialFrame = main.initialFrame
        const keys = [main.textureKey, ...forms.map((form) => form.textureKey)]
        if (new Set(keys).size !== keys.length) throw new Error(`Shapeshift visual "${main.textureKey}" repeats a texture key: ${keys.join(", ")}`)
    }

    /** Select a full-size source frame immediately, even before the next animation starts. */
    setFormTexture(creature: Creature, textureKey: string): void {
        const visual = textureKey === this.textureKey ? this.main : this.forms.find((form) => form.textureKey === textureKey)
        if (!visual) throw new Error(`Unknown form texture "${textureKey}" for "${this.textureKey}"`)
        creature.setTexture(textureKey, visual.initialFrame)
    }

    override preload(scene: Phaser.Scene): void {
        this.main.preload(scene)
        for (const form of this.forms) form.preload(scene)
    }

    override createAnimations(creature: Creature): void {
        this.main.createAnimations(creature)
        for (const form of this.forms) form.createAnimations(creature, form.textureKey)
    }
}
