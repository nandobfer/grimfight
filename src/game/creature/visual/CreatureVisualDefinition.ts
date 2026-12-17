import type { Creature } from "../Creature"

export abstract class CreatureVisualDefinition {
    abstract readonly textureKey: string
    readonly initialFrame?: string | number

    abstract preload(scene: Phaser.Scene): void

    /**
     * Shared animations of this visual. `identifier` prefixes their keys: the creature name for its
     * own visual, or a form key for an extra texture the creature switches to (GRI-56).
     */
    abstract createAnimations(creature: Creature, identifier?: string): void
}
