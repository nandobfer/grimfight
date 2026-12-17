import { afterEach, describe, expect, it, vi } from "vitest"

// Real creatures with their real health/resource bars, level badge, animations and glow,
// under the permissive Phaser runtime stub.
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
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import { Summon } from "../../src/game/systems/Summon"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { ProgressBar } from "../../src/game/ui/ProgressBar"
import { LevelBadge } from "../../src/game/ui/LevelBadge"
import { createCombatArena, type CombatArena } from "../support/combatArena"

void Game

afterEach(() => {
    vi.restoreAllMocks()
})

function spyBars() {
    return {
        setValue: vi.spyOn(ProgressBar.prototype, "setValue"),
        setShield: vi.spyOn(ProgressBar.prototype, "setShield"),
        setColor: vi.spyOn(ProgressBar.prototype, "setColor"),
        fadeOut: vi.spyOn(ProgressBar.prototype, "fadeOut"),
        destroy: vi.spyOn(ProgressBar.prototype, "destroy"),
    }
}

type BarSpies = ReturnType<typeof spyBars>

/** The bars the creature drew on (health bar = the one that draws the shield). */
function barsOf(spies: BarSpies, creature: Creature) {
    const owned = (spy: { mock: { contexts: unknown[] } }) => new Set(spy.mock.contexts.filter((bar) => (bar as ProgressBar).target === creature))
    const all = new Set([...owned(spies.setValue), ...owned(spies.setColor), ...owned(spies.setShield)]) as Set<ProgressBar>
    const health = [...owned(spies.setShield)][0] as ProgressBar
    const resource = [...all].find((bar) => bar !== health) as ProgressBar
    return { health, resource, all }
}

function lastCallOn<T extends unknown[]>(spy: { mock: { calls: T[]; contexts: unknown[] } }, bar: ProgressBar): T | undefined {
    for (let index = spy.mock.calls.length - 1; index >= 0; index--) {
        if (spy.mock.contexts[index] === bar) return spy.mock.calls[index]
    }
    return undefined
}

function callsOn(spy: { mock: { contexts: unknown[] } }, bar: ProgressBar) {
    return spy.mock.contexts.filter((context) => context === bar).length
}

function fighters(arena: CombatArena) {
    const archer = arena.addPlayer(new Archer(arena.scene, `archer-${Math.random()}`), 0, 0)
    const skeleton = arena.addEnemy(new Skeleton(arena.scene), 300, 0)
    archer.manaLocked = true
    skeleton.manaLocked = true
    return { archer, skeleton }
}

/** A creature-local animation state that only knows the shared animations, plus a stop spy. */
function trackAnimationState(creature: Creature) {
    const stop = vi.fn()
    Object.assign(creature, { anims: { get: () => undefined, stop } })
    return stop
}

describe("bars follow the creature state", () => {
    it("damage, healing and shields redraw the health bar with the current values", () => {
        const spies = spyBars()
        const arena = createCombatArena()
        const { archer, skeleton } = fighters(arena)
        const { health } = barsOf(spies, skeleton)
        expect(health).toBeDefined()

        skeleton.takeDamage(30, archer, "true")
        expect(lastCallOn(spies.setValue, health)).toEqual([skeleton.health, skeleton.maxHealth])

        skeleton.gainShield(20)
        expect(lastCallOn(spies.setShield, health)).toEqual([skeleton.shield, skeleton.health, skeleton.maxHealth])

        skeleton.takeDamage(25, archer, "true")
        expect(lastCallOn(spies.setValue, health)).toEqual([skeleton.health, skeleton.maxHealth])
        expect(lastCallOn(spies.setShield, health)).toEqual([0, skeleton.health, skeleton.maxHealth])

        skeleton.heal(10)
        expect(lastCallOn(spies.setValue, health)).toEqual([skeleton.health, skeleton.maxHealth])
    })

    it("the resource bar follows mana, and switching resource recolors and refills it", () => {
        const spies = spyBars()
        const arena = createCombatArena()
        const { skeleton } = fighters(arena)
        skeleton.manaLocked = false
        skeleton.casting = true // no cast when the bar fills
        const { resource } = barsOf(spies, skeleton)
        expect(resource).toBeDefined()

        skeleton.gainMana(5)
        expect(lastCallOn(spies.setValue, resource)).toEqual([skeleton.mana, skeleton.maxMana])
        const manaColor = lastCallOn(spies.setColor, resource)?.[0]

        skeleton.setResourceType("rage")
        expect(lastCallOn(spies.setColor, resource)?.[0]).not.toBe(manaColor)
        expect(lastCallOn(spies.setValue, resource)).toEqual([skeleton.rage, skeleton.maxRage])
        skeleton.gainRage(7)
        expect(lastCallOn(spies.setValue, resource)).toEqual([skeleton.rage, skeleton.maxRage])

        skeleton.setResourceType("energy")
        expect(lastCallOn(spies.setValue, resource)).toEqual([skeleton.energy, skeleton.maxEnergy])
    })

    it("death fades both bars, and the character's level badge too", () => {
        const spies = spyBars()
        const badgeFade = vi.spyOn(LevelBadge.prototype, "fadeOut")
        const arena = createCombatArena()
        const { archer, skeleton } = fighters(arena)
        const archerBars = barsOf(spies, archer)

        archer.takeDamage(archer.maxHealth * 10, skeleton, "true")

        expect(callsOn(spies.fadeOut, archerBars.health)).toBe(1)
        expect(callsOn(spies.fadeOut, archerBars.resource)).toBe(1)
        expect(badgeFade).toHaveBeenCalledTimes(1)
    })
})

describe("animations follow the creature state", () => {
    it("idle after reset, attack key in the target's direction, honoring overridden attack animations", () => {
        const arena = createCombatArena()
        const { archer, skeleton } = fighters(arena)
        skeleton.refreshStats()
        expect(arena.lastPlay(skeleton)).toBe("skeleton-idle-down")

        skeleton.teleportTo(-10, 0)
        arena.frame()
        expect(skeleton.facing).toBe("right")
        // the target changed sides before the attack started: the attack faces it
        skeleton.teleportTo(10, 0)
        arena.frame()
        expect(skeleton.facing).toBe("left")
        expect(arena.lastPlay(skeleton)).toMatch(/^skeleton-attacking[12]-left$/)
        // Both bow shots use the shared attack selection.
        expect(archer.facing).toBe("right")
        expect(arena.lastPlay(archer)).toMatch(/^laherce-attacking[12]-right$/)
    })

    it("facing follows the angle to the target", () => {
        const arena = createCombatArena()
        const { archer, skeleton } = fighters(arena)
        archer.target = skeleton
        for (const [x, y, facing] of [
            [100, 0, "right"],
            [-100, 0, "left"],
            [0, 100, "down"],
            [0, -100, "up"],
        ] as const) {
            skeleton.teleportTo(x, y)
            archer.updateFacingDirection()
            expect(archer.facing).toBe(facing)
        }
        archer.target = undefined
        archer.updateFacingDirection()
        expect(archer.facing).toBe("down")
    })

    it("death stops the animations", () => {
        const arena = createCombatArena()
        const { archer, skeleton } = fighters(arena)
        const stop = trackAnimationState(skeleton)

        skeleton.takeDamage(skeleton.maxHealth * 10, archer, "true")

        expect(stop).toHaveBeenCalled()
        expect(skeleton.rotation).not.toBe(0)
    })

    it("a finished one-shot play leaves no listener behind, and a later stop does not clean it up again", () => {
        const arena = createCombatArena()
        const { skeleton } = fighters(arena)
        const baseline = ["animationupdate", "animationcomplete", "animationstop"].map((event) => skeleton.listenerCount(event))
        const impact = vi.fn()
        const cleanup = vi.fn()

        skeleton.onAnimationFrame("skeleton-attacking1-down", 2, impact, cleanup)
        arena.playAnimation(skeleton)
        skeleton.emit("animationstop", { key: "skeleton-attacking1-down" })

        expect(impact).toHaveBeenCalledTimes(1)
        expect(cleanup).toHaveBeenCalledTimes(1)
        expect(["animationupdate", "animationcomplete", "animationstop"].map((event) => skeleton.listenerCount(event))).toEqual(baseline)
    })

    it("an attack interrupted before its impact frame deals no damage, frees the unit and leaves no listener", () => {
        const arena = createCombatArena()
        const { archer, skeleton } = fighters(arena)
        archer.attackLocked = true
        skeleton.teleportTo(10, 0)
        const events = ["animationupdate", "animationcomplete", "animationstop"]
        const baseline = events.map((event) => skeleton.listenerCount(event))

        arena.frame()
        arena.frame()
        expect(skeleton.attacking).toBe(true)
        const key = arena.lastPlay(skeleton) as string
        expect(key).toMatch(/-attacking[12]-/)
        const impactFrame = skeleton.getAttackAnimationImpactFrame(key.split("-")[1])
        expect(impactFrame).toBeGreaterThan(1)
        const takeDamage = vi.spyOn(archer, "takeDamage")

        // Phaser stops the play when another animation (idle after a target switch) replaces it
        skeleton.emit("animationupdate", { key }, { index: 1 })
        skeleton.emit("animationstop", { key })

        expect(skeleton.attacking).toBe(false)
        expect(takeDamage).not.toHaveBeenCalled()
        expect(events.map((event) => skeleton.listenerCount(event))).toEqual(baseline)
        for (let index = 1; index <= 20; index++) skeleton.emit("animationupdate", { key }, { index })
        expect(takeDamage).not.toHaveBeenCalled()
    })

    it("a missing animation still runs the impact and the cleanup right away", () => {
        const arena = createCombatArena()
        const { skeleton } = fighters(arena)
        trackAnimationState(skeleton)
        const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
        const impact = vi.fn()
        const cleanup = vi.fn()

        skeleton.onAnimationFrame("skeleton-missing-down", 1, impact, cleanup)

        expect(impact).toHaveBeenCalledTimes(1)
        expect(cleanup).toHaveBeenCalledTimes(1)
        expect(skeleton.listenerCount("animationupdate")).toBe(0)
        expect(warn).toHaveBeenCalled()
    })
})

describe("destroying a creature disposes its helpers", () => {
    function prepare(arena: CombatArena, creature: Creature) {
        creature.manaLocked = true
        const item = ItemRegistry.create("warmog", arena.scene)
        creature.equipItem(item, true)
        const removeFrom = vi.spyOn(item, "removeFrom")
        return { item, removeFrom }
    }

    function expectDisposed(spies: BarSpies, bars: Set<ProgressBar>, creature: Creature, removeFrom: { mock: { calls: unknown[] } }) {
        expect(bars.size).toBe(2)
        for (const bar of bars) expect(callsOn(spies.destroy, bar)).toBe(1)
        expect(creature.listenerCount("animationupdate")).toBe(0)
        expect(creature.resourceScopes.size).toBe(0)
        expect(removeFrom.mock.calls).toHaveLength(1)
    }

    it.each([
        ["character", (arena: CombatArena) => arena.addPlayer(new Archer(arena.scene, `archer-${Math.random()}`), 0, 0)],
        ["monster", (arena: CombatArena) => arena.addEnemy(new Skeleton(arena.scene), 0, 0)],
    ])("%s: bars, glow, animation listeners, item scopes are released once, a second destroy is a no-op", (_kind, build) => {
        const spies = spyBars()
        const arena = createCombatArena()
        const enemy = arena.addPlayer(new Archer(arena.scene, "far"), 2000, 2000)
        enemy.attackLocked = true
        const creature = build(arena)
        const { removeFrom } = prepare(arena, creature)
        creature.addGlow(0x330033, 2)
        const glowTween = arena.tweens.at(-1)
        // a flash in progress
        creature.glowTemporarily(0xffffff, 2, 1_000)
        const flashTween = arena.tweens.at(-1)
        expect(flashTween).not.toBe(glowTween)
        expect(flashTween?.stopped).toBe(false)
        // an attack animation in progress
        creature.onAnimationFrame(`${creature.name}-idle-down`, 1, () => {})
        expect(creature.listenerCount("animationupdate")).toBe(1)
        const bars = barsOf(spies, creature).all

        creature.destroy()
        creature.destroy()

        expectDisposed(spies, bars, creature, removeFrom)
        expect(glowTween?.stopped).toBe(true)
        expect(flashTween?.stopped).toBe(true)
    })

    it("summon: destroyed with its minion group, bars released once", () => {
        const spies = spyBars()
        const arena = createCombatArena()
        arena.addEnemy(new Skeleton(arena.scene), 2000, 2000)
        const master = arena.addPlayer(new Archer(arena.scene, "master"), 0, 0)
        const summon = arena.record(Summon.summon("skeleton", master))
        const { removeFrom } = prepare(arena, summon)
        const bars = barsOf(spies, summon).all

        arena.playerTeam.minions.clear(true, true)
        summon.destroy()

        expectDisposed(spies, bars, summon, removeFrom)
    })

    it("dying then being destroyed while the bars fade stops every fade (summon and character)", () => {
        const arena = createCombatArena()
        const enemy = arena.addEnemy(new Skeleton(arena.scene), 2000, 2000)
        enemy.attackLocked = true
        const master = arena.addPlayer(new Archer(arena.scene, "fading-master"), 0, 0)
        const summon = arena.record(Summon.summon("skeleton", master))
        const fadesSince = (start: number) =>
            arena.tweens.slice(start).filter((tween) => typeof (tween.config.targets as { a?: unknown })?.a === "number")

        let start = arena.tweens.length
        summon.takeDamage(summon.maxHealth * 10, enemy, "true")
        const summonFades = fadesSince(start)
        expect(summonFades).toHaveLength(2)
        expect(summonFades.every((tween) => !tween.stopped)).toBe(true)

        arena.playerTeam.minions.clear(true, true)
        expect(summonFades.every((tween) => tween.stopped)).toBe(true)

        start = arena.tweens.length
        master.takeDamage(master.maxHealth * 10, enemy, "true")
        // health bar, resource bar and level badge
        const masterFades = fadesSince(start)
        expect(masterFades).toHaveLength(3)

        master.destroy()
        expect(masterFades.every((tween) => tween.stopped)).toBe(true)
    })

    it("character removed through its group: the bars are released once", () => {
        const spies = spyBars()
        const arena = createCombatArena()
        const archer = arena.addPlayer(new Archer(arena.scene, "grouped"), 0, 0)
        const bars = barsOf(spies, archer).all

        archer.destroyUi()
        archer.destroy()

        expect(bars.size).toBe(2)
        for (const bar of bars) expect(callsOn(spies.destroy, bar)).toBe(1)
    })
})

describe("aura glow", () => {
    it("adding the glow again replaces the previous tween; removing it stops it", () => {
        const arena = createCombatArena()
        const { skeleton } = fighters(arena)
        skeleton.addGlow(0x330033, 2)
        const first = arena.tweens.at(-1)
        skeleton.addGlow(0x330033, 2)
        const second = arena.tweens.at(-1)

        expect(second).not.toBe(first)
        expect(first?.stopped).toBe(true)
        expect(second?.stopped).toBe(false)

        skeleton.removeAuraGlow()
        expect(second?.stopped).toBe(true)
    })
})
