import type { Creature } from "../../src/game/creature/Creature"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import type { Monster } from "../../src/game/creature/monsters/Monster"
import type { DungeonAbility } from "../../src/game/creature/monsters/DungeonAbility"
import { CombatClock } from "../../src/game/systems/CombatClock"
import type { Strike } from "../../src/game/systems/MonsterAttacks/StrikeGeometry"
import { createCombatArena } from "./combatArena"

/**
 * A Tower combat arena for the dungeon species: real monsters, real mana regeneration and a
 * combat clock that advances with every frame. Basic attacks never land (no animation is
 * replayed) and nobody walks (velocities are not integrated), so every change of health or
 * position comes from the ability under test.
 */
export function createTowerAbilityArena(bounds = { left: 0, top: 0, right: 448, bottom: 448 }) {
    const arena = createCombatArena()
    const clock = new CombatClock()
    Object.assign(arena.scene, { combatClock: clock, arenaBounds: bounds })
    const frame = (delta = 16) => {
        clock.advance(delta)
        arena.frame(delta)
    }
    const spawn = (name: string, team: "player" | "enemy", x: number, y: number) => {
        const monster = MonsterRegistry.create(name, arena.scene)
        const joined = team === "player" ? arena.addPlayer(monster, x, y) : arena.addEnemy(monster, x, y)
        joined.reset()
        joined.teleportTo(x, y)
        return joined
    }
    const abilityOf = (monster: Monster) => (monster as unknown as { dungeon: DungeonAbility }).dungeon
    /** Frames until the next cast (mana gained only by regeneration); the mana read at the cast. */
    const untilCast = (monster: Monster, maxFrames = 4000) => {
        let cast: { frame: number; manaAtCast: number; strike?: Strike } | undefined
        const listener = () => (cast = { frame: 0, manaAtCast: monster.mana, strike: abilityOf(monster).runner.pendingStrike })
        monster.once("cast", listener)
        for (let i = 0; i < maxFrames && !cast; i++) {
            frame()
            if (cast) cast.frame = i
        }
        monster.off("cast", listener)
        return cast
    }
    const advance = (ms: number, delta = 16) => {
        for (let t = 0; t < ms; t += delta) frame(delta)
    }
    const health = (creatures: Creature[]) => creatures.map((c) => c.health)
    return { ...arena, clock, frame, spawn, abilityOf, untilCast, advance, health }
}
