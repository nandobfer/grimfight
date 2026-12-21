import { afterEach, describe, expect, it, vi } from "vitest"

const phaser = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    ;(globalThis as Record<string, unknown>).Phaser = runtime
    return { runtime }
})
vi.mock("phaser", () => new Proxy({ __esModule: true }, {
    get: (target, key) => (key === "default" ? phaser.runtime : key in target ? Reflect.get(target, key) : phaser.runtime[key]),
    has: () => true,
}))

import { Game } from "../../src/game/scenes/Game"
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import { Freeze } from "../../src/game/objects/StatusEffect/Freeze"
import { BOSS_SPECIES, type BossSpecies } from "../../src/game/systems/MonsterAttacks/MonsterAttackPatterns"
import { hit } from "../../src/game/systems/MonsterAttacks/StrikeGeometry"
import { towerBossBalance, towerStrikeFactor, towerStrikeWarning, TOWER_RANGE_UNIT } from "../../src/game/systems/MonsterAttacks/TowerMonsterBalance"
import { buildTowerStrike, towerLaneSpan } from "../../src/game/systems/MonsterAttacks/TowerStrikePlacement"
import { createTowerAbilityArena } from "../support/towerAbilityArena"

void Game
afterEach(() => vi.restoreAllMocks())

const species = Object.keys(BOSS_SPECIES) as BossSpecies[]
const board = { left: 0, top: 0, right: 448, bottom: 448 }

function bossArena(name: BossSpecies) {
    const a = createTowerAbilityArena(board)
    const boss = a.spawn(name, "enemy", 224, 224)
    boss.makeBoss(boss.challengeRating * 2)
    // As the encounter does once the items are equipped.
    boss.refreshStats()
    boss.mana = 0
    const spots = [[290, 224], [150, 300], [300, 120], [100, 100], [360, 360], [224, 400], [60, 224], [224, 40]]
    const foes = spots.map(([x, y]) => a.spawn("zombie", "player", x, y))
    for (const foe of foes) foe.maxHealth = foe.health = 1_000_000
    return { a, boss, foes }
}

describe.each(species)("%s pattern in the Tower", (name) => {
    const pattern = BOSS_SPECIES[name].pattern

    it("casts the four original strikes in order, one per natural mana bar, and loops", () => {
        const { a, boss } = bossArena(name)
        expect(boss.maxMana).toBe(towerBossBalance.maxMana)
        const seen: string[] = []
        for (let cast = 0; cast < pattern.length + 1; cast++) {
            const result = a.untilCast(boss)!
            expect(result).toBeDefined()
            expect(result.manaAtCast).toBe(0)
            seen.push(result.strike!.name)
            expect(result.strike!.shape).toBe(pattern[result.strike!.kind].shape)
            expect(result.strike!.duration).toBe(towerStrikeWarning(pattern[result.strike!.kind]))
            a.advance(result.strike!.duration + 32)
            boss.teleportTo(224, 224)
        }
        expect(seen).toEqual([...pattern.map((attack) => attack.name), pattern[0].name])
    })

    it("hits from the strike's own geometry and attribute, once per victim", () => {
        for (const [kind, attack] of pattern.entries()) {
            const { a, boss, foes } = bossArena(name)
            for (let i = 0; i < kind; i++) {
                const earlier = a.untilCast(boss)!
                a.advance(earlier.strike!.duration + 32)
                boss.teleportTo(224, 224)
            }
            const result = a.untilCast(boss)!
            const strike = result.strike!
            expect(strike.kind).toBe(kind)
            const spies = foes.map((foe) => vi.spyOn(foe, "takeDamage"))
            const calc = vi.spyOn(boss, "calculateDamage")
            const inside = foes.map((foe) => hit(strike, foe))
            a.advance(strike.duration + 32)
            const raw = boss[attack.attribute] * towerStrikeFactor(attack)
            const strikeHits = spies.map((spy) => spy.mock.calls.filter((call) => call[5] === attack.name))
            strikeHits.forEach((calls, index) => expect(calls).toHaveLength(inside[index] ? 1 : 0))
            expect(inside.some(Boolean)).toBe(true)
            for (const calls of strikeHits) for (const call of calls) expect(call[6]).toBe(attack.basic ? "basic-attack" : undefined)
            const rawCalls = calc.mock.calls.map((call) => call[0])
            for (const calls of strikeHits) if (calls.length) expect(rawCalls).toContainEqual(expect.closeTo(raw, 6))
        }
    })

    it("applies control on impact only inside the strikes that declare it", () => {
        const { a, boss, foes } = bossArena(name)
        const controlled = (foe: (typeof foes)[number]) => foe.frozen || foe.rooted || foe.webbed
        let declared = 0
        for (const attack of pattern) {
            const result = a.untilCast(boss)!
            const strike = result.strike!
            expect(strike.name).toBe(attack.name)
            expect(foes.some(controlled)).toBe(false)
            const inside = foes.map((foe) => hit(strike, foe))
            a.advance(strike.duration + 16)
            if (attack.control) {
                declared++
                expect(inside.some(Boolean)).toBe(true)
                foes.forEach((foe, index) => {
                    expect(controlled(foe)).toBe(inside[index])
                    if (inside[index]) expect(name === "glacial_guardian" ? foe.frozen : foe.rooted).toBe(true)
                })
            } else expect(foes.some(controlled)).toBe(false)
            // Let every control run out (and its recovery window) before the next strike.
            for (let i = 0; i < 400 && foes.some(controlled); i++) a.frame()
            expect(a.abilityOf(boss).runner.active).toBe(false)
            boss.mana = 0
            for (const foe of foes) foe.recoverUntil = 0
            boss.teleportTo(224, 224)
        }
        expect(declared).toBe(pattern.filter((attack) => attack.control).length)
    })

    it.each(["freeze", "death"] as const)("a %s before the impact also removes the themed warning art", (cause) => {
        const { a, boss, foes } = bossArena(name)
        const first = a.untilCast(boss)!
        a.frame()
        const runner = a.abilityOf(boss).runner as unknown as { effects?: { images: unknown[] } }
        expect(runner.effects?.images.length).toBeGreaterThan(0)
        if (cause === "freeze") new Freeze(boss, foes[0], 400).start()
        else boss.emit("died", boss)
        expect(runner.effects?.images).toHaveLength(0)
        const before = a.health(foes)
        for (let t = 0; t < first.strike!.duration + 64; t += 16) {
            a.frame()
            if (!a.abilityOf(boss).runner.active) expect(runner.effects?.images).toHaveLength(0)
        }
        expect(a.health(foes)).toEqual(before)
    })

    it("restarts the pattern after the round reset", () => {
        const { a, boss } = bossArena(name)
        a.untilCast(boss)
        expect(a.abilityOf(boss).pattern!.next).toBe(1)
        boss.reset()
        expect(a.abilityOf(boss).pattern!.next).toBe(0)
        expect(a.abilityOf(boss).runner.active).toBe(false)
    })

    it("a freeze during the warning cancels it without refund and keeps the next strike in order", () => {
        const { a, boss, foes } = bossArena(name)
        const first = a.untilCast(boss)!
        new Freeze(boss, foes[0], 400).start()
        const before = a.health(foes)
        a.advance(first.strike!.duration + 64)
        expect(a.health(foes)).toEqual(before)
        expect(a.abilityOf(boss).pattern!.next).toBe(1)
        expect(boss.casting).toBe(false)
    })
})

describe("Tower fitting of the boss strikes", () => {
    it("caps cones, targeted circles and charges to the board", () => {
        const caster = { x: 224, y: 224, extents: { left: 8, right: 8, top: 8, bottom: 8 } }
        const targets = [{ x: 300, y: 224 }, { x: 150, y: 150 }, { x: 100, y: 300 }, { x: 400, y: 400 }]
        for (const { pattern } of Object.values(BOSS_SPECIES)) {
            for (const [kind, attack] of pattern.entries()) {
                const strike = buildTowerStrike(attack, kind, caster, targets, board, 0)!
                if (attack.shape === "cone") expect(strike.radius).toBeLessThanOrEqual(towerBossBalance.coneReach * TOWER_RANGE_UNIT)
                if (attack.shape === "circles" && attack.centers !== "origin") {
                    expect(strike.points.length).toBeLessThanOrEqual(towerBossBalance.targetedCircles)
                    expect(strike.radius).toBeLessThanOrEqual(towerBossBalance.targetedRadius * TOWER_RANGE_UNIT)
                }
                if (attack.charge) expect(strike.length).toBeLessThanOrEqual(towerBossBalance.chargeReach * TOWER_RANGE_UNIT)
            }
        }
    })

    it.each([
        ["5x5", { left: 0, top: 0, right: 320, bottom: 320 }],
        ["7x7", { left: 0, top: 0, right: 448, bottom: 448 }],
        ["9x8", { left: 0, top: 0, right: 576, bottom: 512 }],
    ])("parallel lanes leave free corridors on the %s board", (_, bounds) => {
        const caster = { x: (bounds.left + bounds.right) / 2, y: (bounds.top + bounds.bottom) / 2, extents: { left: 8, right: 8, top: 8, bottom: 8 } }
        for (const { pattern } of Object.values(BOSS_SPECIES)) {
            for (const [kind, attack] of pattern.entries()) {
                if (attack.layout !== "grid") continue
                const strike = buildTowerStrike(attack, kind, caster, [{ x: caster.x + 40, y: caster.y }], bounds, 0)!
                const { span } = towerLaneSpan(bounds, caster)
                expect(2 * strike.radius).toBeLessThan(span.spacing)
                // Some cell center of the board stays outside every lane.
                let free = 0
                for (let x = bounds.left + 32; x < bounds.right; x += 64) for (let y = bounds.top + 32; y < bounds.bottom; y += 64) if (!hit(strike, { x, y })) free++
                expect(free).toBeGreaterThan(0)
            }
        }
    })

    it("a charge stops at the wall and is skipped when the boss already touches it", () => {
        const charge = BOSS_SPECIES.skeleton_king.pattern.find((attack) => attack.charge)!
        const extents = { left: 8, right: 8, top: 8, bottom: 8 }
        const strike = buildTowerStrike(charge, 3, { x: 300, y: 224, extents }, [{ x: 600, y: 224 }], board, 0)!
        expect(strike.points[0].x).toBeLessThanOrEqual(board.right - extents.right)
        expect(buildTowerStrike(charge, 3, { x: board.right - 8, y: 224, extents }, [{ x: 600, y: 224 }], board, 0)).toBeUndefined()
    })
})

describe("Skeleton King in the Tower", () => {
    it("never casts the Slam inherited from the skeleton", () => {
        const slam = vi.spyOn(Skeleton.prototype, "castAbility")
        const { a, boss } = bossArena("skeleton_king")
        a.untilCast(boss)
        a.advance(2000)
        expect(slam).not.toHaveBeenCalled()
    })

    it("Execução real moves the king along the announced lane", () => {
        const { a, boss } = bossArena("skeleton_king")
        const pattern = BOSS_SPECIES.skeleton_king.pattern
        const kind = pattern.findIndex((attack) => attack.charge)
        for (let i = 0; i < kind; i++) {
            const result = a.untilCast(boss)!
            a.advance(result.strike!.duration + 32)
            boss.teleportTo(224, 224)
        }
        const result = a.untilCast(boss)!
        expect(result.strike!.kind).toBe(kind)
        const end = result.strike!.points[0]
        a.advance(result.strike!.duration + 32)
        expect(boss.x).toBeCloseTo(end.x, 6)
        expect(boss.y).toBeCloseTo(end.y, 6)
    })
})
