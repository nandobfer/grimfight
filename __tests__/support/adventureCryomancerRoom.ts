import { vi } from "vitest"
import { createCreatureScene } from "./creatureWorld"
import { installAnimationClock } from "./phaserAnimationClock"
import type { Creature } from "../../src/game/creature/Creature"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import type { SkeletonCryomancer } from "../../src/game/creature/monsters/SkeletonCryomancer"
import { AdventureEncounter } from "../../src/game/systems/Adventure/AdventureEncounter"
import { AdventureEnemy } from "../../src/game/systems/Adventure/AdventureEnemy"
import { AdventureEnemySimulation } from "../../src/game/systems/Adventure/AdventureEnemySimulation"
import { training } from "../../src/game/systems/Adventure/AdventureTypes"
import { DungeonGeometry } from "../../src/game/systems/Adventure/Dungeon/DungeonGeometry"
import { DungeonLayout } from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"
import { DungeonNavigation } from "../../src/game/systems/Adventure/Dungeon/DungeonNavigation"
import { CombatClock } from "../../src/game/systems/CombatClock"

/** Requires the Phaser runtime stub (vi.hoisted + vi.mock("phaser")) installed by the test. */
export const ROW = 256

/**
 * One Adventure room with real Cryomancers driven by `AdventureEnemy`: the combat clock, the
 * group bands, the AI decisions, mana regeneration and the attack animations all run as in the
 * game; the hero stands still (nobody walks: velocities are not integrated).
 */
export function adventureRoom(options: { door?: boolean; map?: DungeonLayout } = {}) {
    const { scene, anims } = createCreatureScene({ state: "fighting" })
    const clock = new CombatClock()
    const hero = CharacterRegistry.create("maximus", scene, "hero")
    hero.levelUpTo(training.level)
    hero.refreshStats()
    Object.assign(hero, { visible: true, active: true })
    const enemies: Creature[] = []
    Object.assign(scene, {
        combatClock: clock,
        combatProximity: { queryAvoidanceNeighbors: () => [], queryCircle: () => [], invalidate: () => {} },
        playerTeam: { contains: (u: Creature) => u === hero, getChildren: () => [hero], minions: { getChildren: () => [] }, damageChart: { plotHealing: vi.fn() } },
        enemyTeam: { contains: (u: Creature) => enemies.includes(u), getChildren: () => enemies, minions: { getChildren: () => [] } },
    })
    hero.team = scene.playerTeam
    const map = options.map ?? new DungeonLayout(40, 8, 1)
    if (!options.map) map.carve(1, 1, 38, 6)
    if (options.door) map.doors.push({ id: 0, gate: false, x: 448, y: 64, width: 64, height: 384 })
    const geo = new DungeonGeometry(map)
    const nav = new DungeonNavigation(geo)
    const encounter = new AdventureEncounter("a", "p")
    const group = new AdventureEnemySimulation()
    const animations: ReturnType<typeof installAnimationClock>[] = []
    const add = (name: string, x: number, y = ROW, id = `e${enemies.length + 1}`) => {
        const u = MonsterRegistry.create(name, scene)
        enemies.push(u)
        u.team = scene.enemyTeam
        u.refreshStats()
        u.setPosition(x, y)
        Object.assign(u, { visible: true, active: true })
        const agent = new AdventureEnemy(u, encounter, hero, nav, { id, name, origin: { x, y }, patrol: [{ x, y }], seed: enemies.length }, group)
        u.control = agent
        // The bases of a new floor are applied before the last rebuild of its stats.
        u.refreshStats()
        // The visual registers its clips when the creature is built.
        animations.push(installAnimationClock(u, [...anims.animations.values()].map((a) => ({ key: a.key, frames: a.frames.length }))))
        return { unit: u, agent }
    }
    const cryomancer = (x: number, y = ROW, id?: string) => {
        const { unit, agent } = add("skeleton_cryomancer", x, y, id)
        return { unit: unit as SkeletonCryomancer, agent }
    }
    /** What AdventureScene does on a new floor, after the last rebuild: the bar opens full. */
    const newFloor = (u: SkeletonCryomancer) => {
        u.mana = u.maxMana
    }
    const step = (delta = 16) => {
        clock.advance(delta)
        group.update(hero)
        for (const a of animations) a.step(delta)
        for (const u of enemies) if (u.active) u.update(clock.nowMs, delta)
    }
    const advance = (ms: number) => {
        for (let t = 0; t < ms; t += 16) step()
    }
    const casts = (u: Creature) => {
        const at: { time: number; mana: number }[] = []
        u.on("cast", () => at.push({ time: clock.nowMs, mana: u.mana }))
        return at
    }
    const nevasca = (u: Creature) => {
        const spy = vi.spyOn(u, "takeDamage")
        return () => spy.mock.calls.filter((call) => call[5] === "Nevasca")
    }
    hero.setPosition(2000, ROW)
    return { scene, clock, hero, geo, group, encounter, add, cryomancer, newFloor, step, advance, casts, nevasca }
}

