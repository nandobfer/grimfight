import "./skeletonRuntime"
import "../../src/game/scenes/Game"
import { createCombatArena } from "./combatArena"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import type { Knight } from "../../src/game/creature/classes/Maximus"
export { legion } from "../../src/game/systems/FallenLegion/FallenLegionRules"
export function arena() {
    const { scene, addPlayer, addEnemy } = createCombatArena()
    const u = addPlayer(CharacterRegistry.create("maximus", scene, "hero"), 200, 200) as Knight
    const t = addEnemy(MonsterRegistry.create("armored_skeleton", scene), 244, 224)
    u.target = t
    const l = u.legion
    return { u, t, l, scene, cast: () => u.gainMana(u.maxMana), hit: (amount = u.shield) => u.takeDamage(amount, t, "true") }
}
