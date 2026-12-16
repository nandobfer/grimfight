import { describe, expect, it, vi } from "vitest"

// Real Game round entry (startRound → RoundFlow → team resets), real Character/Monster damage
// (takeDamage with shields, death) and the real Sterak's Gauge, under the Phaser runtime stub.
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
import { Barbarian } from "../../src/game/creature/classes/Barbarian"
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import { Sterak, STERAK_SHIELD_RATIO, STERAK_THRESHOLD } from "../../src/game/systems/Items/completed/Sterak"
import { createCombatArena, type CombatArena } from "../support/combatArena"

void Game
vi.spyOn(console, "log").mockImplementation(() => {})

function equipSterak(creature: Creature, arena: CombatArena) {
    creature.equipItem(new Sterak(arena.scene), true)
    creature.refreshStats()
}

/** Counts every shield the bearer receives from its own Sterak. */
function watchShields(bearer: Creature) {
    const grants: number[] = []
    bearer.on("gain-shield", (value: number, healer?: Creature) => {
        if (healer === bearer) grants.push(value)
    })
    return grants
}

/** True damage that leaves the bearer's health at `ratio` of its max health (shield first). */
function hitDownTo(bearer: Creature, attacker: Creature, ratio: number) {
    const damage = bearer.shield + Math.max(0, bearer.health - bearer.maxHealth * ratio)
    bearer.takeDamage(damage, attacker, "true")
}

function setup() {
    const arena = createCombatArena({ state: "idle" })
    const character = arena.addPlayer(new Barbarian(arena.scene, "sterak-barbarian"), 0, 0)
    const monster = arena.addEnemy(new Skeleton(arena.scene), 260, 0)
    for (const bearer of [character, monster]) {
        // Sturdy units: no stray damage decides the round while the test hits them by hand.
        bearer.baseMaxHealth *= 50
        equipSterak(bearer, arena)
    }
    return { arena, character, monster }
}

function startRound(arena: CombatArena) {
    expect(arena.scene.startRound()).toBe(true)
    expect(arena.scene.state).toBe("fighting")
}

describe.each(["character", "monster"] as const)("Sterak's Gauge on a %s through a real round", (kind) => {
    function bearerOf(units: ReturnType<typeof setup>) {
        return kind === "character" ? { bearer: units.character, attacker: units.monster } : { bearer: units.monster, attacker: units.character }
    }

    it("grants one shield, the shield absorbs damage, later hits never grant another, and a lethal blow kills", () => {
        const units = setup()
        const { arena } = units
        const { bearer, attacker } = bearerOf(units)
        const grants = watchShields(bearer)
        startRound(arena)

        // Above the threshold: no shield.
        hitDownTo(bearer, attacker, (1 + STERAK_THRESHOLD) / 2)
        expect(grants).toEqual([])
        expect(bearer.shield).toBe(0)

        // Reaching the threshold: one shield, sized from max health and the item's ratio.
        hitDownTo(bearer, attacker, STERAK_THRESHOLD * 0.9)
        expect(grants).toHaveLength(1)
        expect(grants[0]).toBeCloseTo(bearer.maxHealth * STERAK_SHIELD_RATIO)
        expect(bearer.shield).toBeCloseTo(bearer.maxHealth * STERAK_SHIELD_RATIO)

        // The shield takes the next hit before health.
        const health = bearer.health
        const shield = bearer.shield
        bearer.takeDamage(shield / 2, attacker, "true")
        expect(bearer.health).toBe(health)
        expect(bearer.shield).toBeCloseTo(shield / 2)

        // Further hits below the threshold never grant another shield.
        for (let hit = 0; hit < 5; hit++) hitDownTo(bearer, attacker, STERAK_THRESHOLD * 0.5 ** (hit + 2))
        expect(grants).toHaveLength(1)
        expect(bearer.shield).toBe(0)

        // The bearer is not immortal: a blow larger than what is left kills it.
        bearer.takeDamage(bearer.health + bearer.shield + 1, attacker, "true")
        expect(bearer.active).toBe(false)
        expect(grants).toHaveLength(1)
    })

    it("a stat refresh in the middle of the battle does not re-arm a spent shield", () => {
        const units = setup()
        const { arena } = units
        const { bearer, attacker } = bearerOf(units)
        const grants = watchShields(bearer)
        startRound(arena)

        hitDownTo(bearer, attacker, STERAK_THRESHOLD * 0.9)
        expect(grants).toHaveLength(1)

        // Same battle, the team is recalculated (a unit added from the debug menu, an aura lost).
        bearer.team.reset()
        expect(arena.scene.state).toBe("fighting")
        hitDownTo(bearer, attacker, STERAK_THRESHOLD * 0.5)
        hitDownTo(bearer, attacker, STERAK_THRESHOLD * 0.25)

        expect(grants).toHaveLength(1)
    })

    it("the next round started from preparation grants the shield again, once", () => {
        const units = setup()
        const { arena } = units
        const { bearer, attacker } = bearerOf(units)
        const grants = watchShields(bearer)

        for (let round = 1; round <= 3; round++) {
            startRound(arena)
            expect(bearer.health).toBe(bearer.maxHealth)
            hitDownTo(bearer, attacker, STERAK_THRESHOLD * 0.9)
            hitDownTo(bearer, attacker, STERAK_THRESHOLD * 0.5)
            expect(grants).toHaveLength(round)

            // Back to preparation through the scene's own floor reset.
            arena.scene.resetFloor()
            expect(arena.scene.state).toBe("idle")
        }
    })
})
