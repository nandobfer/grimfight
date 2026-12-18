import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"

/** Synthetic combatants used only in non-rendering tests have no Phaser assets. */
export function registerFixtureVisual(textureKey: string) {
    if (!CreatureVisualRegistry.get(textureKey)) CreatureVisualRegistry.register(textureKey, {
        textureKey, preload() {}, createAnimations() {},
    })
}
