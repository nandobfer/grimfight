import { describe, expect, it, vi } from "vitest"

// A whole round with a mixed composition (melee, ranged, summoner) against skeletons, all
// real game classes with their own abilities, under the permissive Phaser runtime stub.
const phaser = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    ;(globalThis as Record<string, unknown>).Phaser = runtime
    return { runtime }
})

vi.mock("phaser", () => {
    const runtime = phaser.runtime
    return new Proxy(
        { __esModule: true },
        {
            get: (target, key) => (key === "default" ? runtime : key in target ? Reflect.get(target, key) : runtime[key]),
            has: () => true,
        }
    )
})

import { Game } from "../../src/game/scenes/Game"
import type { Creature } from "../../src/game/creature/Creature"
import { Archer } from "../../src/game/creature/classes/Archer"
import { Barbarian } from "../../src/game/creature/classes/Barbarian"
import { Necromancer } from "../../src/game/creature/classes/Necromancer"
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import { EventBus } from "../../src/game/tools/EventBus"
import { createCombatArena, type CombatArena } from "../support/combatArena"

void Game
vi.spyOn(console, "log").mockImplementation(() => {})

function composition(arena: CombatArena) {
    const barbarian = arena.addPlayer(new Barbarian(arena.scene, "mixed-barbarian"), 0, 40)
    const archer = arena.addPlayer(new Archer(arena.scene, "mixed-archer"), -120, 0)
    const necromancer = arena.addPlayer(new Necromancer(arena.scene, "mixed-necromancer"), -120, 80)
    barbarian.levelUp()
    const enemies = [arena.addEnemy(new Skeleton(arena.scene), 260, 0), arena.addEnemy(new Skeleton(arena.scene), 260, 80)]
    // Sturdy enemies: the fight lasts long enough for every ability to come up.
    for (const enemy of enemies) {
        enemy.baseMaxHealth *= 20
        enemy.refreshStats()
    }
    return { barbarian, archer, necromancer, players: [barbarian, archer, necromancer] as Creature[], enemies }
}

function runRound(arena: CombatArena, maxSteps = 20_000) {
    let steps = 0
    while (arena.scene.state === "fighting" && steps++ < maxSteps) arena.step(16)
    arena.flushTimers()
    return steps
}

describe("mixed composition round (melee, ranged, summoner)", () => {
    it("the round resolves once, abilities fire, the summon fights and is cleared on reset", () => {
        const arena = createCombatArena()
        const { archer, necromancer, enemies } = composition(arena)
        const casts = new Map<Creature, number>()
        for (const caster of [archer, necromancer]) caster.on("cast", () => casts.set(caster, (casts.get(caster) ?? 0) + 1))
        const summonHits: Creature[] = []
        for (const enemy of enemies) enemy.on("damage-taken", (_damage: number, attacker: Creature) => attacker.master === necromancer && summonHits.push(attacker))
        const minionSizes: number[] = []
        const originalStep = arena.step
        const step = (delta: number) => {
            originalStep(delta)
            minionSizes.push(arena.playerTeam.minions.getChildren().length)
        }

        let guard = 0
        while (arena.scene.state === "fighting" && guard++ < 20_000) step(16)
        arena.flushTimers()

        expect(arena.scene.state).toBe("idle")
        expect(arena.outcomes).toHaveLength(1)
        expect(casts.get(necromancer) ?? 0).toBeGreaterThan(0)
        expect(casts.get(archer) ?? 0).toBeGreaterThan(0)
        expect(summonHits.length).toBeGreaterThan(0)
        expect(Math.max(...minionSizes)).toBeGreaterThan(0)
        if (arena.outcomes[0] === "victory") expect(enemies.every((enemy) => !enemy.active)).toBe(true)

        arena.playerTeam.reset()
        expect(arena.playerTeam.minions.getChildren()).toHaveLength(0)
    })

    it("the leveled unit keeps its level and is tougher than a fresh one", () => {
        const arena = createCombatArena()
        const { barbarian } = composition(arena)
        const fresh = arena.addPlayer(new Barbarian(arena.scene, "fresh-barbarian"), 0, 200)

        runRound(arena)
        barbarian.refreshStats()
        fresh.refreshStats()

        expect(barbarian.level).toBeGreaterThan(fresh.level)
        expect(barbarian.maxHealth).toBeGreaterThan(fresh.maxHealth)
    })

    it("a character's death is published to the interface", () => {
        const arena = createCombatArena()
        const { archer, enemies } = composition(arena)
        const updates = vi.fn()
        EventBus.on(`character-${archer.id}-update`, updates)

        archer.takeDamage(archer.maxHealth * 10, enemies[0], "true")
        EventBus.off(`character-${archer.id}-update`, updates)

        expect(updates).toHaveBeenCalledWith(archer)
    })
})
