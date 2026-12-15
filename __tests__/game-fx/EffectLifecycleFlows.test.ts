import { beforeEach, describe, expect, it, vi } from "vitest"
import { FakeEmitter, FakeGroup, FakeScene } from "../support/fakePhaser"

const freezes = vi.hoisted(() => [] as { target: unknown; duration: number }[])

vi.mock("phaser", async () => (await import("../support/fakePhaser")).fakePhaserModule)
vi.mock("../../src/game/objects/StatusEffect/Freeze", () => ({
    Freeze: class {
        constructor(
            readonly target: unknown,
            readonly user: unknown,
            readonly duration: number
        ) {}
        start() {
            freezes.push({ target: this.target, duration: this.duration })
        }
    },
}))

// The creature, item and monster registries import each other; load them in an order that resolves the cycles.
const { Banguela } = await import("../../src/game/creature/classes/Banguela")
await import("../../src/game/systems/Items/ItemRegistry")
await import("../../src/game/creature/monsters/MonsterRegistry")
const { EventBus } = await import("../../src/game/tools/EventBus")
const { Blizzard } = await import("../../src/game/fx/Blizzard")
const { Dot } = await import("../../src/game/objects/StatusEffect/Dot")
const { Monster } = await import("../../src/game/creature/monsters/Monster")
const { defaultBattleTimerOptions } = await import("../../src/game/systems/BattleTimer")

const FRAME_MS = 16
const OVERTIME = defaultBattleTimerOptions.overtimeSpeedMultiplier
const SPEEDS = [
    ["normal speed", 1],
    ["overtime", OVERTIME],
] as const

class FakeUnit extends FakeEmitter {
    active = true
    statusEffects = new Set<{ update(delta: number): void; getRemainingRawDamage?: () => number }>()
    damageTaken: { value: number; type: string; source?: string }[] = []
    constructor(
        readonly scene: FakeScene,
        public x = 0,
        public y = 0
    ) {
        super()
    }
    takeDamage(value: number, _from: unknown, type: string, _crit: boolean, _emit: boolean, source?: string) {
        this.damageTaken.push({ value, type, source })
    }
    get totalDamage() {
        return this.damageTaken.reduce((sum, hit) => sum + hit.value, 0)
    }
}

function createTeam() {
    const team = new FakeGroup()
    team.minions = new FakeGroup()
    return team
}

/** Mirrors Creature.selfUpdate: status effects advance with the raw frame delta. */
function frame(scene: FakeScene, units: FakeUnit[], rawDelta = FRAME_MS) {
    scene.frame(rawDelta)
    for (const unit of units) {
        for (const effect of [...unit.statusEffects]) effect.update(rawDelta)
    }
}

function runFor(scene: FakeScene, units: FakeUnit[], rawMs: number) {
    for (let elapsed = 0; elapsed < rawMs; elapsed += FRAME_MS) frame(scene, units)
}

function createBlizzardScenario(speed: number) {
    const scene = new FakeScene()
    scene.setGameSpeed(speed)
    const enemies = createTeam()
    const target = Object.assign(new FakeUnit(scene), { team: enemies })
    const summon = new FakeUnit(scene)
    enemies.add(target)
    enemies.minions!.add(summon)

    const caster = Object.assign(new FakeUnit(scene), {
        abilityName: "Blizzard",
        stopChanneling: vi.fn(),
        calculateDamage: (value: number) => ({ value, crit: false }),
    })

    const baseline = scene.snapshot()
    const gameStateListeners = EventBus.listenerCount("gamestate")
    const damageDuration = 900
    const blizzard = new Blizzard(caster as never, target as never, 10, 1, damageDuration, 300)

    return { scene, enemies, target, summon, caster, blizzard, baseline, gameStateListeners, damageDuration }
}

beforeEach(() => {
    freezes.length = 0
    // Each scenario owns its own scene; drop round listeners left by effects from previous scenarios.
    EventBus.removeAllListeners("gamestate")
})

type DotLike = InstanceType<typeof Dot>

/** Damage the same Dot deals when it runs its full course on its own, as the reference for "damage unchanged". */
function referenceDotDamage(scene: FakeScene, dot: DotLike) {
    const unit = new FakeUnit(scene)
    const reference = new Dot({
        abilityName: dot.abilityName,
        damageType: dot.damageType,
        duration: dot.duration,
        target: unit as never,
        tickDamage: dot.tickDamage,
        tickRate: dot.tickRate,
        user: dot.user,
    })
    reference.start()
    for (let guard = 0; unit.statusEffects.size > 0 && guard < 10_000; guard++) reference.update(FRAME_MS)
    return unit.totalDamage
}

describe("Blizzard lifecycle", () => {
    describe.each(SPEEDS)("at %s", (_label, speed) => {
        it("expires after its damage duration of raw combat time even when it hits nobody", () => {
            const { scene, blizzard, caster, baseline, gameStateListeners, damageDuration } = createBlizzardScenario(speed)
            expect(scene.snapshot().colliders).toBe(baseline.colliders + 2)

            runFor(scene, [], damageDuration - FRAME_MS * 2)
            expect(blizzard.active).toBe(true)
            expect(caster.stopChanneling).not.toHaveBeenCalled()

            runFor(scene, [], FRAME_MS * 3)
            expect(blizzard.active).toBe(false)
            expect(caster.stopChanneling).toHaveBeenCalledTimes(1)
            expect(scene.snapshot()).toEqual(baseline)
            expect(EventBus.listenerCount("gamestate")).toBe(gameStateListeners)

            runFor(scene, [], damageDuration)
            expect(caster.stopChanneling).toHaveBeenCalledTimes(1)
        })

        it("damages and freezes units and summons once each, ending together with the damage of an immediate hit", () => {
            const { scene, enemies, target, summon, caster, blizzard, baseline, damageDuration } = createBlizzardScenario(speed)

            scene.world.overlap(enemies, target)
            scene.world.overlap(enemies.minions, summon)
            scene.world.overlap(enemies, target)
            scene.world.overlap(enemies.minions, summon)

            expect(freezes.map((freeze) => freeze.target)).toEqual([target, summon])
            const [targetDot] = [...target.statusEffects]
            const [summonDot] = [...summon.statusEffects]
            expect(target.statusEffects.size).toBe(1)
            expect(summon.statusEffects.size).toBe(1)
            const expectedTargetDamage = referenceDotDamage(scene, targetDot as unknown as DotLike)
            const expectedSummonDamage = referenceDotDamage(scene, summonDot as unknown as DotLike)
            expect(expectedTargetDamage).toBeGreaterThan(0)

            let elapsed = 0
            while (blizzard.active && elapsed < damageDuration * 4) {
                frame(scene, [target, summon])
                elapsed += FRAME_MS
            }

            // The storm and the damage share one clock: both end within the same frame window.
            expect(elapsed).toBeGreaterThanOrEqual(damageDuration)
            expect(elapsed).toBeLessThan(damageDuration + FRAME_MS * 2)
            runFor(scene, [target, summon], FRAME_MS * 2)

            expect(target.statusEffects.size).toBe(0)
            expect(summon.statusEffects.size).toBe(0)
            expect(target.totalDamage).toBeCloseTo(expectedTargetDamage)
            expect(summon.totalDamage).toBeCloseTo(expectedSummonDamage)
            expect(target.damageTaken.every((hit) => hit.type === "cold" && hit.source === caster.abilityName)).toBe(true)
            expect(caster.stopChanneling).toHaveBeenCalledTimes(1)
            expect(scene.snapshot()).toEqual(baseline)
        })

        it("still hits a unit that enters late in the window", () => {
            const { scene, enemies, blizzard, damageDuration } = createBlizzardScenario(speed)
            const lateUnit = new FakeUnit(scene)

            runFor(scene, [], damageDuration - FRAME_MS * 3)
            expect(blizzard.active).toBe(true)

            scene.world.overlap(enemies, lateUnit)

            expect(lateUnit.statusEffects.size).toBe(1)
            expect(freezes.map((freeze) => freeze.target)).toContain(lateUnit)
        })
    })

    it.each(["victory", "defeat"])("returns colliders and releases the caster when the round goes back to idle after %s", () => {
        const { scene, blizzard, caster, baseline, gameStateListeners, damageDuration } = createBlizzardScenario(1)

        EventBus.emit("gamestate", "fighting")
        expect(blizzard.active).toBe(true)

        // Both Game.onFloorDefeated (victory) and Game.onPlayerDefeated (defeat) end in changeState("idle").
        EventBus.emit("gamestate", "idle")

        expect(blizzard.active).toBe(false)
        expect(caster.stopChanneling).toHaveBeenCalledTimes(1)
        expect(scene.snapshot()).toEqual(baseline)
        expect(EventBus.listenerCount("gamestate")).toBe(gameStateListeners)

        runFor(scene, [], damageDuration * 2)
        expect(caster.stopChanneling).toHaveBeenCalledTimes(1)
    })

    it("keeps the storm alive after the caster dies until its own expiry", () => {
        const { scene, blizzard, caster, damageDuration } = createBlizzardScenario(1)

        caster.active = false
        caster.emit("died")
        runFor(scene, [], damageDuration / 2)

        expect(blizzard.active).toBe(true)
        runFor(scene, [], damageDuration)
        expect(blizzard.active).toBe(false)
    })
})

function createBanguelaScenario(options: { abilityPower?: number } = {}) {
    const scene = new FakeScene()
    const enemies = createTeam()
    const target = new FakeUnit(scene, 300, 0)
    enemies.add(target)

    const banguela = Object.create(Banguela.prototype) as InstanceType<typeof Banguela> & FakeEmitter
    Object.assign(banguela, {
        scene,
        x: 0,
        y: 0,
        active: true,
        facing: "right",
        abilityPower: options.abilityPower ?? 100,
        attackDamage: 50,
        abilityName: "Flaming Orbs",
        casting: false,
        target,
        calculateDamage: (value: number) => ({ value, crit: false }),
        getEnemyTeam: () => enemies,
    })

    const baseline = scene.snapshot()
    const gameStateListeners = EventBus.listenerCount("gamestate")
    banguela.castAbility()

    return { scene, enemies, target, banguela, baseline, gameStateListeners }
}

function preparedResources(scene: FakeScene) {
    const orbs = [...scene.perRoundFx.children]
    const fireballs = [...scene.projectiles.children] as { active: boolean; visible: boolean; destroyed: boolean; body: { velocity: { x: number } } }[]
    return { orbs, fireballs }
}

function runTimers(scene: FakeScene) {
    for (let guard = 0; guard < 500 && scene.time.timers.some((timer) => timer.loopDelay === undefined); guard++) {
        scene.frame(FRAME_MS)
    }
}

function expectFullyReleased(scenario: ReturnType<typeof createBanguelaScenario>) {
    const { scene, banguela, baseline, gameStateListeners } = scenario
    expect(scene.snapshot()).toEqual(baseline)
    expect(EventBus.listenerCount("gamestate")).toBe(gameStateListeners)
    expect(banguela.listenerCount("died")).toBe(0)
    expect(banguela.listenerCount("destroy")).toBe(0)
}

describe("Banguela flaming orbs lifecycle", () => {
    it("prepares orbs with light, rotation and a hidden fireball each", () => {
        const { scene, baseline } = createBanguelaScenario()
        const { orbs, fireballs } = preparedResources(scene)

        expect(orbs.length).toBeGreaterThan(0)
        expect(fireballs).toHaveLength(orbs.length)
        expect(fireballs.every((fireball) => !fireball.active && !fireball.visible)).toBe(true)
        expect(scene.snapshot().lights).toBeGreaterThan(baseline.lights)
        expect(scene.snapshot().tweens).toBeGreaterThan(baseline.tweens)
    })

    it.each([
        ["the target is removed", (s: ReturnType<typeof createBanguelaScenario>) => (s.banguela.target = undefined)],
        ["the target becomes inactive", (s: ReturnType<typeof createBanguelaScenario>) => (s.target.active = false)],
    ])("releases orb, light, rotation and hidden fireball without firing when %s", (_label, loseTarget) => {
        const scenario = createBanguelaScenario()
        const { orbs, fireballs } = preparedResources(scenario.scene)

        loseTarget(scenario)
        runTimers(scenario.scene)

        expect(orbs.every((orb) => (orb as { destroyed: boolean }).destroyed)).toBe(true)
        expect(fireballs.every((fireball) => fireball.destroyed && !fireball.visible)).toBe(true)
        expect(scenario.target.damageTaken).toHaveLength(0)
        expectFullyReleased(scenario)
    })

    it.each([
        ["Banguela dies", (s: ReturnType<typeof createBanguelaScenario>) => {
            s.banguela.active = false
            s.banguela.emit("died")
        }],
        ["the round returns to idle", () => EventBus.emit("gamestate", "idle")],
    ])("releases every prepared orb immediately when %s", (_label, interrupt) => {
        const scenario = createBanguelaScenario()

        interrupt(scenario)

        expectFullyReleased(scenario)
        runTimers(scenario.scene)
        expect(scenario.target.damageTaken).toHaveLength(0)
    })

    it("fires every orb at a valid target and hands each fireball to its own lifecycle", () => {
        const scenario = createBanguelaScenario()
        const { scene, enemies, target, baseline } = scenario
        const { orbs, fireballs } = preparedResources(scene)

        runTimers(scene)

        expect(orbs.every((orb) => (orb as { destroyed: boolean }).destroyed)).toBe(true)
        expect(fireballs.every((fireball) => fireball.active && fireball.visible && fireball.body.velocity.x > 0)).toBe(true)
        expect(scene.perRoundFx.children.size).toBe(baseline.perRoundFx)
        expect(scenario.banguela.listenerCount("died")).toBe(0)

        scene.world.overlap(enemies, target)

        expect(target.damageTaken).toHaveLength(fireballs.length)
        expect(target.damageTaken.every((hit) => hit.type === "fire" && hit.source === "Flaming Orbs" && hit.value > 0)).toBe(true)
        expectFullyReleased(scenario)
    })
})

describe("Boss aura glow lifecycle", () => {
    function createBoss(scene: FakeScene) {
        const boss = Object.create(Monster.prototype) as InstanceType<typeof Monster> & FakeEmitter
        const glows: { destroyed: boolean }[] = []
        Object.assign(boss, {
            scene,
            challengeRating: 10,
            postFX: {
                addGlow: () => {
                    const glow = { outerStrength: 0, innerStrength: 0, destroyed: false, destroy: () => (glow.destroyed = true) }
                    glows.push(glow)
                    return glow
                },
                remove: () => undefined,
            },
        })
        ;(boss as unknown as { addDarkAura(): void }).addDarkAura()
        return { boss, glows }
    }

    it("does not accumulate glow tweens when bosses are created and destroyed repeatedly", () => {
        const scene = new FakeScene()
        const baseline = scene.tweens.active.size

        for (let cycle = 0; cycle < 10; cycle++) {
            const { boss, glows } = createBoss(scene)
            expect(scene.tweens.active.size).toBe(baseline + 1)

            boss.destroy()

            expect(scene.tweens.active.size).toBe(baseline)
            expect(glows.every((glow) => glow.destroyed)).toBe(true)
        }
    })

    it("replaces the previous glow instead of stacking tweens and removes it on demand", () => {
        const scene = new FakeScene()
        const { boss, glows } = createBoss(scene)

        boss.addGlow(0xffffff, 2)
        expect(scene.tweens.active.size).toBe(1)
        expect(glows[0].destroyed).toBe(true)

        boss.removeAuraGlow()
        expect(scene.tweens.active.size).toBe(0)
        expect(boss.auraGlow).toBeUndefined()
        expect(boss.listenerCount("destroy")).toBe(0)
    })
})
