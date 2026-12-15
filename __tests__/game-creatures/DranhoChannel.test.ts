import { describe, expect, it } from "vitest"
import {
    calculateDranhoAlliedAverageAp,
    calculateDranhoChannelDamage,
    DRANHO_CHANNEL_SELF_AP_RATIO,
    DRANHO_CHANNEL_TEAM_AP_RATIO,
    DRANHO_CHANNEL_TICK_MS,
    DranhoChannelController,
    isDranhoChannelTargetValid,
} from "../../src/game/creature/classes/DranhoChannel"

describe("Dranho channel", () => {
    it("calculates finite non-negative channel damage", () => {
        const damage = calculateDranhoChannelDamage(120, 90)

        expect(Number.isFinite(damage)).toBe(true)
        expect(damage).toBeGreaterThanOrEqual(0)
    })

    it("scales proportionally with raw multipliers", () => {
        const baseDamage = calculateDranhoChannelDamage(100, 80)
        const amplifiedDamage = calculateDranhoChannelDamage(100, 80, 1.5)

        expect(amplifiedDamage).toBeCloseTo(baseDamage * 1.5)
    })

    it("increases when Dranho ability power increases", () => {
        const lowerDamage = calculateDranhoChannelDamage(80, 100)
        const higherDamage = calculateDranhoChannelDamage(120, 100)

        expect(higherDamage).toBeGreaterThan(lowerDamage)
    })

    it("increases when allied average ability power increases", () => {
        const lowerDamage = calculateDranhoChannelDamage(100, 80)
        const higherDamage = calculateDranhoChannelDamage(100, 120)

        expect(higherDamage).toBeGreaterThan(lowerDamage)
    })

    it("keeps self and allied contributions balanced when their ability power is equal", () => {
        const selfAp = 100
        const alliedAverageAp = 100
        const selfContribution = selfAp * DRANHO_CHANNEL_SELF_AP_RATIO
        const alliedContribution = alliedAverageAp * DRANHO_CHANNEL_TEAM_AP_RATIO

        expect(selfContribution).toBeCloseTo(alliedContribution)
    })

    it("calculates allied average AP without negative contribution", () => {
        expect(calculateDranhoAlliedAverageAp([100, 50, -20])).toBeCloseTo(50)
        expect(calculateDranhoAlliedAverageAp([])).toBe(0)
    })

    it("exposes a positive finite channel tick interval", () => {
        expect(Number.isFinite(DRANHO_CHANNEL_TICK_MS)).toBe(true)
        expect(DRANHO_CHANNEL_TICK_MS).toBeGreaterThan(0)
    })
})

type FakeCreature = { name: string; active: boolean; canBeTargeted: boolean; health: number }

type FakeWorld = {
    state: "fighting" | "idle"
    caster: FakeCreature & { target?: FakeCreature }
    enemies: FakeCreature[]
}

function creature(name: string): FakeCreature {
    return { name, active: true, canBeTargeted: true, health: 1 }
}

function createWorld(enemyCount = 2): FakeWorld {
    return {
        state: "fighting",
        caster: creature("dranho"),
        enemies: Array.from({ length: enemyCount }, (_, index) => creature(`enemy-${index}`)),
    }
}

/**
 * Mirrors Dranho.withTargetUpdate: channel on the current target, draw only the
 * validated target, and look for a new enemy when the channel is lost.
 */
function createHarness(world: FakeWorld, onDamage: (target: FakeCreature) => void = () => {}) {
    const controller = new DranhoChannelController<FakeCreature>()
    const damaged: FakeCreature[] = []
    const drawn: FakeCreature[] = []
    let lostCount = 0

    const findEnemy = () => world.enemies.find((enemy) => isDranhoChannelTargetValid(enemy))

    const frame = (delta: number) => {
        if (world.state !== "fighting" || !world.caster.active) return
        const target = world.caster.target
        if (!isDranhoChannelTargetValid(target)) {
            world.caster.target = findEnemy()
            return
        }

        const step = controller.advance(target, delta, {
            dealDamage: (channelTarget) => {
                damaged.push(channelTarget)
                onDamage(channelTarget)
            },
            isCurrentTarget: (channelTarget) => world.caster.target === channelTarget,
            isCasterAlive: () => world.caster.active && world.caster.health > 0,
        })

        if (step.status === "lost") {
            lostCount++
            if (world.caster.active && world.state === "fighting") world.caster.target = findEnemy()
            return
        }

        drawn.push(step.target)
    }

    return { controller, damaged, drawn, frame, lost: () => lostCount }
}

function removeFromCasterTarget(world: FakeWorld, target: FakeCreature) {
    if (world.caster.target === target) world.caster.target = undefined
}

describe("Dranho channel losing its target mid-tick", () => {
    it("ends safely when a Slime splits and becomes untargetable from the channel damage", () => {
        const world = createWorld()
        const [slime, other] = world.enemies
        world.caster.target = slime
        const harness = createHarness(world, (target) => {
            if (target !== slime) return
            slime.canBeTargeted = false
            removeFromCasterTarget(world, slime)
        })

        expect(() => harness.frame(DRANHO_CHANNEL_TICK_MS)).not.toThrow()

        expect(harness.lost()).toBe(1)
        expect(harness.drawn).not.toContain(slime)
        expect(harness.controller.target).toBeUndefined()
        expect(world.caster.target).toBe(other)

        harness.frame(DRANHO_CHANNEL_TICK_MS)
        expect(harness.damaged.at(-1)).toBe(other)
        expect(harness.drawn.at(-1)).toBe(other)
    })

    it("ends safely when Night Edge turns the target untargetable from the channel damage", () => {
        const world = createWorld()
        const [bearer, other] = world.enemies
        world.caster.target = bearer
        const harness = createHarness(world, (target) => {
            if (target !== bearer) return
            bearer.canBeTargeted = false
            removeFromCasterTarget(world, bearer)
        })

        expect(() => harness.frame(DRANHO_CHANNEL_TICK_MS)).not.toThrow()
        for (let i = 0; i < 3; i++) harness.frame(DRANHO_CHANNEL_TICK_MS)

        expect(harness.damaged.filter((target) => target === bearer)).toHaveLength(1)
        expect(harness.drawn).not.toContain(bearer)
        expect(harness.damaged.at(-1)).toBe(other)
    })

    it("stops without drawing when the channel damage kills the last enemy and ends the round", () => {
        const world = createWorld(1)
        const [last] = world.enemies
        world.caster.target = last
        const harness = createHarness(world, (target) => {
            target.health = 0
            target.active = false
            world.state = "idle"
        })

        expect(() => harness.frame(DRANHO_CHANNEL_TICK_MS)).not.toThrow()

        expect(harness.lost()).toBe(1)
        expect(harness.drawn).toHaveLength(0)
        expect(harness.controller.target).toBeUndefined()

        harness.frame(DRANHO_CHANNEL_TICK_MS)
        expect(harness.damaged).toHaveLength(1)
    })

    it("stops when Dranho dies from thorns triggered by his own channel damage", () => {
        const world = createWorld()
        const [thorny] = world.enemies
        world.caster.target = thorny
        const harness = createHarness(world, () => {
            world.caster.health = 0
            world.caster.active = false
        })

        expect(() => harness.frame(DRANHO_CHANNEL_TICK_MS)).not.toThrow()

        expect(harness.lost()).toBe(1)
        expect(harness.drawn).toHaveLength(0)
        expect(harness.controller.target).toBeUndefined()
    })

    it("does not damage or keep an invalid target given at entry", () => {
        const world = createWorld()
        const [target] = world.enemies
        target.canBeTargeted = false
        const controller = new DranhoChannelController<FakeCreature>()
        let damageCalls = 0

        const step = controller.advance(target, DRANHO_CHANNEL_TICK_MS, {
            dealDamage: () => damageCalls++,
            isCurrentTarget: () => true,
            isCasterAlive: () => true,
        })

        expect(step.status).toBe("lost")
        expect(damageCalls).toBe(0)
        expect(controller.target).toBeUndefined()
    })
})

describe("Dranho channel cadence", () => {
    const hooks = (damaged: FakeCreature[]) => ({
        dealDamage: (target: FakeCreature) => damaged.push(target),
        isCurrentTarget: () => true,
        isCasterAlive: () => true,
    })

    it("restarts the cadence when the target changes, without residual damage", () => {
        const controller = new DranhoChannelController<FakeCreature>()
        const first = creature("first")
        const second = creature("second")
        const damaged: FakeCreature[] = []
        const almostTick = DRANHO_CHANNEL_TICK_MS * 0.9
        const smallStep = DRANHO_CHANNEL_TICK_MS * 0.2

        controller.advance(first, almostTick, hooks(damaged))
        controller.advance(second, smallStep, hooks(damaged))
        expect(damaged).toHaveLength(0)

        controller.advance(second, DRANHO_CHANNEL_TICK_MS - smallStep, hooks(damaged))
        expect(damaged).toEqual([second])
    })

    it("deals every tick a long frame spans and keeps the leftover time (high game speed)", () => {
        const controller = new DranhoChannelController<FakeCreature>()
        const target = creature("target")
        const damaged: FakeCreature[] = []

        controller.advance(target, DRANHO_CHANNEL_TICK_MS * 3.5, hooks(damaged))
        expect(damaged).toHaveLength(3)

        controller.advance(target, DRANHO_CHANNEL_TICK_MS * 0.5, hooks(damaged))
        expect(damaged).toHaveLength(4)
    })

    it("ticks the same number of times for the same combat time at any frame rate", () => {
        const total = DRANHO_CHANNEL_TICK_MS * 6
        const counts = [1000 / 60, 1000 / 144, (1000 / 60) * 4].map((frame) => {
            const controller = new DranhoChannelController<FakeCreature>()
            const target = creature("target")
            const damaged: FakeCreature[] = []
            for (let elapsed = 0; elapsed + frame <= total + 1e-9; elapsed += frame) controller.advance(target, frame, hooks(damaged))
            return damaged.length
        })

        for (const count of counts) expect(Math.abs(count - counts[0])).toBeLessThanOrEqual(1)
    })

    it("stops ticking inside a long frame once the target is lost", () => {
        const controller = new DranhoChannelController<FakeCreature>()
        const target = creature("target")
        const damaged: FakeCreature[] = []
        const lethal = {
            ...hooks(damaged),
            dealDamage: (victim: FakeCreature) => {
                damaged.push(victim)
                victim.active = false
            },
        }

        const step = controller.advance(target, DRANHO_CHANNEL_TICK_MS * 3, lethal)

        expect(step.status).toBe("lost")
        expect(damaged).toHaveLength(1)
    })

    it("starts from zero after reset", () => {
        const controller = new DranhoChannelController<FakeCreature>()
        const target = creature("target")
        const damaged: FakeCreature[] = []

        controller.advance(target, DRANHO_CHANNEL_TICK_MS * 0.9, hooks(damaged))
        controller.reset()
        controller.advance(target, DRANHO_CHANNEL_TICK_MS * 0.2, hooks(damaged))

        expect(damaged).toHaveLength(0)
    })

    it("ignores non-finite or negative frame deltas", () => {
        const controller = new DranhoChannelController<FakeCreature>()
        const target = creature("target")
        const damaged: FakeCreature[] = []

        controller.advance(target, Number.NaN, hooks(damaged))
        controller.advance(target, Number.POSITIVE_INFINITY, hooks(damaged))
        controller.advance(target, -DRANHO_CHANNEL_TICK_MS, hooks(damaged))
        controller.advance(target, DRANHO_CHANNEL_TICK_MS * 0.5, hooks(damaged))

        expect(damaged).toHaveLength(0)
    })
})
