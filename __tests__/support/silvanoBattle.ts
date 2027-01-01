import { expect } from "vitest"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import type { Silvano } from "../../src/game/creature/classes/Silvano"
import { cellToCenter, worldToCell } from "../../src/game/creature/character/BoardPlacement"
import { type Character } from "../../src/game/creature/character/Character"
import { createCombatArena } from "../support/combatArena"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"

export const g = { cols: 5, rows: 6, allowedRowStart: 3, cellW: 64, cellH: 64, left: 0, top: 0 }
export function battle(row: number) {
    const a = createCombatArena()
    const { scene } = a
    const effects: Phaser.GameObjects.Sprite[] = []
    Object.assign(scene, {
        events: new Phaser.Events.EventEmitter(),
        perRoundFx: { add: (s: Phaser.GameObjects.Sprite) => effects.push(s) },
        audioDirector: undefined,
    })
    Object.assign(scene.grid, g, {
        geometry: () => g,
        worldToCell: (x: number, y: number) => worldToCell(g, x, y),
        cellToCenter: (col: number, row: number) => cellToCenter(g, { col, row }),
        getBandForRow: (r: number) => ["front", "middle", "back"][r - 3],
    })
    Object.assign(a.playerTeam, {
        placeAt: (u: Character, p: { x: number; y: number }) => {
            u.boardX = p.x
            u.boardY = p.y
            u.teleportTo(p.x, p.y)
        },
    })
    const m = a.addPlayer(CharacterRegistry.create("silvano", scene, "hero") as Silvano, 160, row * 64 + 32)
    m.boardX = m.x
    m.boardY = m.y
    expect(m.bond.deploy()).toBe(true)
    const [u, v] = m.bond.beasts
    const enemy = a.addEnemy(MonsterRegistry.create("skeleton", scene), u.x, u.y - 28)
    enemy.health = enemy.maxHealth = 10000
    Object.assign(enemy.body, { x: enemy.x - 10, y: enemy.y - 10, width: 20, height: 20 })
    for (const pet of [u, v]) a.record(pet)
    const attack = (pet: typeof u) => {
        pet.target = enemy
        pet.startAttack()
        a.playAnimation(pet)
    }
    return { ...a, m, u, v, enemy, effects, attack }
}
