import { describe, expect, it, vi } from "vitest"

// GRI-63: every dash of Frozen Blades lands both of its hits (physical and cold) on the enemy it
// reaches. Each hit must take health and show its damage number on that enemy, dash after dash, so a
// hit that silently deals nothing (while its FX still plays) is caught.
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

// The damage numbers stay real; the spy only lets the test see each one the player is shown.
vi.mock("../../src/game/ui/DamageNumbers", async (importOriginal) => {
    const actual = (await importOriginal()) as typeof import("../../src/game/ui/DamageNumbers")
    return { ...actual, showDamageText: vi.fn(actual.showDamageText) }
})

import { Game } from "../../src/game/scenes/Game"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { Rukia } from "../../src/game/creature/classes/Rukia"
import { RNG } from "../../src/game/tools/RNG"
import type { Creature } from "../../src/game/creature/Creature"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { showDamageText } from "../../src/game/ui/DamageNumbers"
import { createCombatArena } from "../support/combatArena"
import { observeColdContacts } from "../support/coldContacts"
import { permissive } from "../support/phaserRuntimeStub"

void Game

interface Dash {
    x: number
    y: number
    onComplete: () => void
}

interface Hit {
    type: string
    before: number
    after: number
    shown: Array<{ x: number; y: number; value: unknown; type?: string }>
}

describe("Frozen Blades hits (GRI-63)", () => {
    it.each(["normal", "cold"] as const)("stops at the %s hit when Ymir freezes Rukia in retaliation", freezeOn => {
        const arena = createCombatArena()
        const hero = arena.addPlayer(CharacterRegistry.create("rukia", arena.scene, "ice"))
        Object.assign(arena.enemyTeam, { activeTraits: [] })
        const target = arena.addEnemy(CharacterRegistry.create("ymir", arena.scene, "frost"), 160, 70)
        hero.target = target
        const dashes: Dash[] = []
        Object.assign(arena.scene.tweens, {
            chain: (config: { onStart(): void; onStop(): void }) => ({
                add: (list: Dash[]) => dashes.push(...list), play: config.onStart, stop: config.onStop,
            }),
        })
        const hit = vi.spyOn(target, "takeDamage")
        const afterAttack = vi.fn()
        hero.on("afterAttack", afterAttack)
        hero.gainMana(hero.maxMana)
        // Select the retaliation by damage type, independently of Rukia's critical rolls.
        const roll = vi.spyOn(RNG, "chance").mockImplementation(() => hit.mock.calls.at(-1)?.[2] === freezeOn ? 0 : 100)
        try {
            dashes[0].onComplete()
        } finally {
            roll.mockRestore()
        }
        expect(hero.frozen).toBe(true)
        expect(target.health).toBeGreaterThan(0)
        expect(target.health).toBeLessThan(target.maxHealth)
        expect(hit.mock.calls.map(args => args[2])).toEqual(freezeOn === "cold" ? ["normal", "cold"] : ["normal"])
        expect(afterAttack).not.toHaveBeenCalled()
    })

    it("cancels the chain without returning or landing queued blows", () => {
        const arena = createCombatArena()
        const hero = arena.addPlayer(CharacterRegistry.create("rukia", arena.scene, "ice"))
        const target = arena.addEnemy(MonsterRegistry.create("zombie", arena.scene), 160, 70)
        hero.target = target
        const dashes: Dash[] = []
        const stop = vi.fn()
        Object.assign(arena.scene.tweens, {
            chain: (config: { onStart(): void; onStop(): void }) => ({
                add: (list: Dash[]) => dashes.push(...list), play: config.onStart, stop: stop.mockImplementation(config.onStop),
            }),
        })
        hero.regenMana(1e6)
        expect(dashes.length).toBeGreaterThan(0)
        hero.frozen = true
        expect(stop).toHaveBeenCalledOnce()
        expect(hero.casting || hero.manaLocked).toBe(false)
        hero.frozen = false
        for (const dash of dashes) dash.onComplete()
        expect(target.health).toBe(target.maxHealth)
        expect(arena.tweens.some(t => t.config.targets === hero && "x" in t.config)).toBe(false)
    })

    it("shows one cold impact for the passive on a basic attack", () => {
        const arena = createCombatArena()
        const rukia = arena.addPlayer(CharacterRegistry.create("rukia", arena.scene, "rukia-basic"), 0, 0)
        const target = arena.addEnemy(MonsterRegistry.create("zombie", arena.scene), 60, 75)
        const expectContacts = observeColdContacts(arena.scene)
        rukia.target = target
        rukia.landAttack()
        expectContacts(target, 1)
    })

    it("every dash lands its physical and its cold hit on a controlled target: health drops and a damage number shows for each", () => {
        const arena = createCombatArena()
        const rukia = arena.addPlayer(CharacterRegistry.create("rukia", arena.scene, "rukia-hits") as Rukia, 0, 0)
        // One target that neither splits nor dies: the only enemy, healed before each dash.
        const target: Creature = arena.addEnemy(MonsterRegistry.create("zombie", arena.scene), 160, 70)
        rukia.target = target
        const expectContacts = observeColdContacts(arena.scene)
        expect(rukia.attackDamage).toBeGreaterThan(0)
        expect(rukia.abilityPower).toBeGreaterThan(0)

        const dashes: Dash[] = []
        Object.assign(arena.scene.tweens, {
            chain: () => permissive({ add: (list: Dash[]) => void dashes.push(...list), play: () => undefined, stop: () => undefined }),
        })

        const hits: Hit[] = []
        const shownCalls = vi.mocked(showDamageText).mock.calls
        const takeDamage = target.takeDamage.bind(target)
        target.takeDamage = (...args: Parameters<Creature["takeDamage"]>) => {
            const [, attacker, type, , , source] = args
            const before = target.health
            const shownBefore = shownCalls.length
            const result = takeDamage(...args)
            // onHit also triggers the separate cold passive after each pair.
            if (attacker === rukia) expectContacts(target, type === "cold" ? 1 : 0)
            if (attacker === rukia && source === rukia.abilityName) {
                const shown = shownCalls.slice(shownBefore).map(([, x, y, value, opts]) => ({ x, y, value, type: opts?.type }))
                hits.push({ type, before, after: target.health, shown })
            }
            return result
        }

        rukia.castAbility()
        expect(dashes).toHaveLength(Rukia.abilityAttacksCount)

        dashes.forEach((dash, index) => {
            const label = `dash ${index + 1}`
            target.health = target.maxHealth
            rukia.setPosition(dash.x, dash.y)
            dash.onComplete()
            expectContacts(target, 0)

            // Consecutive dashes on the same target: this dash added exactly its two hits.
            const dashHits = hits.slice(index * 2)
            expect(
                dashHits.map(({ type }) => type),
                label
            ).toEqual(["normal", "cold"])
            for (const hit of dashHits) {
                const lost = hit.before - hit.after
                expect(lost, `${label} ${hit.type}`).toBeGreaterThan(0)
                // The number the player sees for this hit: on the target, with the health it took.
                expect(hit.shown, `${label} ${hit.type}`).toEqual([{ x: target.x, y: target.y, value: Math.round(lost), type: hit.type }])
            }
        })
        expect(hits).toHaveLength(Rukia.abilityAttacksCount * 2)
    })
})
