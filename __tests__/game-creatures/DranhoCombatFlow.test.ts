import { registerFixtureVisual } from "../support/fixtureVisual"
import { afterEach, describe, expect, it, vi } from "vitest"

// Real Dranho, Creature/Character/Monster, Slime, Night Edge, Bramble Vest and the
// Game round-resolution methods run here. Only the Phaser engine is replaced by a
// permissive runtime (see __tests__/support/phaserRuntimeStub.ts).
// Several game modules use the `Phaser` global without importing it, so it must exist
// before any of them is evaluated.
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

// The scene goes first so modules load in the same order as in the app (avoids import cycles).
import { Game } from "../../src/game/scenes/Game"
import type { Creature } from "../../src/game/creature/Creature"
import { CreatureGroup } from "../../src/game/creature/CreatureGroup"
import { Dranho } from "../../src/game/creature/classes/Dranho"
import { calculateDranhoChannelDamage, DRANHO_CHANNEL_TICK_MS } from "../../src/game/creature/classes/DranhoChannel"
import { Slime, slimeSplitHealthThreshold } from "../../src/game/creature/monsters/Slime"
import { Monster } from "../../src/game/creature/monsters/Monster"
import { BattleTimer } from "../../src/game/systems/BattleTimer"
import { Nightedge } from "../../src/game/systems/Items/completed/Nightedge"
import { Bramblevest } from "../../src/game/systems/Items/completed/Bramblevest"
import { permissive } from "../support/phaserRuntimeStub"
import { GRAPHICS_PRESET_STORAGE_KEY, GRAPHICS_PRESETS, GRAPHICS_PROFILES } from "../../src/game/systems/Graphics/GraphicsQuality"
import { GraphicsQualityController } from "../../src/game/systems/Graphics/GraphicsQualityController"
import { DRANHO_ALLY_FLOW_REFRESH_MS } from "../../src/game/creature/classes/DranhoChannelFx"
import { FakeAnimationManager } from "../support/fakeAnimationManager"
import { fxTextures } from "../support/fxTextures"
import { EventEmitter } from "node:events"
import { EventBus } from "../../src/game/tools/EventBus"

afterEach(() => {
    EventBus.emit("gamestate", "idle")
})

type Timer = { at: number; callback: () => void; removed: boolean }

type FakeGraphic = { destroyed: boolean; draws: number }

class TestMonster extends Monster {
    constructor(scene: Game, baseMaxHealth: number) {
        registerFixtureVisual("test-monster")
        super(scene, "test-monster")
        this.baseMaxHealth = baseMaxHealth
    }
}

function createGraphic(): FakeGraphic & Record<string, unknown> {
    const graphic = permissive({
        once: vi.fn(),
        destroyed: false,
        draws: 0,
        setDepth: () => graphic,
        setBlendMode: () => graphic,
        strokePath: () => {
            if (graphic.destroyed) throw new Error("drawing on a destroyed beam")
            graphic.draws++
        },
        destroy: () => {
            graphic.destroyed = true
        },
    })
    return graphic
}

/** A Game instance driven by its own prototype methods for round resolution. */
function createScene() {
    const timers: Timer[] = []
    const graphics: FakeGraphic[] = []
    const outcomes: string[] = []
    let now = 0
    let updatingDranho = false

    const scene = permissive(Object.create(Game.prototype) as Game & Record<string, unknown>)
    Object.assign(scene, {
        state: "fighting",
        endingRound: false,
        manualGameSpeed: 1,
        fastVictory: false,
        floor: 1,
        battleTimer: new BattleTimer(),
        battleTimerHud: { update() {} },
        // Shared creature animations live in the game-wide manager.
        anims: new FakeAnimationManager(),
        textures: permissive(fxTextures),
        events: new EventEmitter(),
        perRoundFx: permissive({ add: vi.fn(), clear: vi.fn() }),
        grid: permissive({ worldToCell: () => undefined, updateCharacterCount() {} }),
        add: permissive({
            sprite: (x: number, y: number, key: string, frame: string) => new Phaser.GameObjects.Sprite(scene, x, y, key, frame),
            // Dranho's beam is the bare `add.graphics()` created during his own update;
            // bars, badges and splash FX are left out of the tracked list.
            graphics: (...args: unknown[]) => {
                const graphic = createGraphic()
                if (updatingDranho && args.length === 0) graphics.push(graphic)
                return graphic
            },
        }),
        time: permissive({
            timeScale: 1,
            delayedCall: (delay: number, callback: () => void) => {
                const timer: Timer = { at: now + delay, callback, removed: false }
                timers.push(timer)
                return { remove: () => (timer.removed = true) }
            },
        }),
        onHitFx() {},
        onFloorDefeated: () => outcomes.push("floor-defeated"),
        onPlayerDefeated: () => outcomes.push("player-defeated"),
    })
    scene.battleTimer.start()

    const playerTeam = new CreatureGroup(scene, true) as CreatureGroup & { activeTraits: unknown[] }
    playerTeam.activeTraits = []
    const enemyTeam = new CreatureGroup(scene, true)
    Object.assign(scene, { playerTeam, enemyTeam })

    const dranho = new Dranho(scene, "dranho-test")
    playerTeam.add(dranho)
    dranho.refreshStats()

    /** Phaser runs due timers, then updates only active group members. */
    const frame = (delta: number) => {
        now += delta
        for (const timer of timers.filter((item) => !item.removed && item.at <= now)) {
            timer.removed = true
            timer.callback()
        }
        for (const player of playerTeam.getChildren()) {
            if (!player.active) continue
            updatingDranho = player === dranho
            try {
                player.update(now, delta)
            } finally {
                updatingDranho = false
            }
        }
        scene.events.emit("postupdate")
    }

    const addEnemy = <T extends Monster>(enemy: T) => {
        enemyTeam.add(enemy)
        enemy.refreshStats()
        enemy.teleportTo(dranho.x, dranho.y)
        return enemy
    }

    const startNextFight = () => {
        scene.state = "fighting"
        scene.battleTimer.start()
        dranho.refreshStats()
    }

    return { scene, dranho, enemyTeam, graphics, outcomes, frame, addEnemy, startNextFight, flushTimers: () => frame(0) }
}

type Arena = ReturnType<typeof createScene>

function expectChannelReleased(arena: Arena) {
    expect(arena.graphics.every((graphic) => graphic.destroyed)).toBe(true)
    expect(arena.dranho.attackLocked).toBe(false)
    expect(arena.dranho.moveLocked).toBe(false)
}

function currentBeam(arena: Arena) {
    return arena.graphics.at(-1)
}

function totalDamage(creature: Creature) {
    return creature.maxHealth - creature.health
}

describe("Dranho combat flow when the channel target is lost (real game classes)", () => {
    it("Slime split from the channel tick: no exception, beam and locks released, loop moves on and the round ends", () => {
        const arena = createScene()
        const slime = arena.addEnemy(new Slime(arena.scene))
        // just above the Slime's own split threshold, so one tick crosses it without killing
        slime.health = slime.maxHealth * slimeSplitHealthThreshold + 1

        arena.frame(0)
        expect(arena.dranho.target).toBe(slime)
        const other = arena.addEnemy(new TestMonster(arena.scene, 100))

        expect(() => arena.frame(DRANHO_CHANNEL_TICK_MS)).not.toThrow()

        const clones = arena.enemyTeam.getChildren().filter((enemy) => enemy !== slime && enemy !== other)
        expect(clones).toHaveLength(1)
        expect(slime.active).toBe(true)
        expect(slime.canBeTargeted).toBe(false)
        expectChannelReleased(arena)

        // the still targetable enemy is picked in the same frame, with a fresh cadence
        expect(arena.dranho.target).toBe(other)
        expect(totalDamage(other)).toBe(0)
        arena.frame(DRANHO_CHANNEL_TICK_MS / 2)
        expect(totalDamage(other)).toBe(0)
        expect(currentBeam(arena)?.destroyed).toBe(false)

        for (let i = 0; i < 400 && arena.scene.state === "fighting"; i++) {
            expect(() => arena.frame(DRANHO_CHANNEL_TICK_MS)).not.toThrow()
        }
        arena.flushTimers()

        expect(arena.enemyTeam.getChildren().every((enemy) => !enemy.active)).toBe(true)
        expect(arena.scene.state).toBe("idle")
        expect(arena.outcomes).toEqual(["floor-defeated"])
        expectChannelReleased(arena)
    })

    it("Night Edge from the channel tick: no exception, beam and locks released, the round still ends", () => {
        const arena = createScene()
        const bearer = arena.addEnemy(new TestMonster(arena.scene, 60))
        bearer.equipItem(new Nightedge(arena.scene), true)
        bearer.refreshStats()

        arena.frame(0)
        expect(arena.dranho.target).toBe(bearer)
        const other = arena.addEnemy(new TestMonster(arena.scene, 100))

        let triggered = false
        for (let i = 0; i < 20 && !triggered; i++) {
            expect(() => arena.frame(DRANHO_CHANNEL_TICK_MS)).not.toThrow()
            triggered = !bearer.canBeTargeted
        }

        expect(triggered).toBe(true)
        expectChannelReleased(arena)

        // the other enemy is picked in the same frame, without residual damage from the old channel
        expect(arena.dranho.target).toBe(other)
        expect(totalDamage(other)).toBe(0)

        const healthWhileUntargetable = bearer.health
        arena.frame(DRANHO_CHANNEL_TICK_MS / 2)
        expect(totalDamage(other)).toBe(0)
        expect(bearer.health).toBe(healthWhileUntargetable)
        expect(currentBeam(arena)?.destroyed).toBe(false)

        arena.frame(DRANHO_CHANNEL_TICK_MS)
        expect(totalDamage(other)).toBeGreaterThan(0)
        expect(bearer.health).toBe(healthWhileUntargetable)

        for (let i = 0; i < 400 && arena.scene.state === "fighting"; i++) {
            expect(() => arena.frame(DRANHO_CHANNEL_TICK_MS)).not.toThrow()
        }
        arena.flushTimers()

        expect(bearer.active).toBe(false)
        expect(other.active).toBe(false)
        expect(arena.scene.state).toBe("idle")
        expect(arena.outcomes).toEqual(["floor-defeated"])
        expectChannelReleased(arena)
    })

    it("death of the target by the channel tick ends the round without drawing on the corpse, and the next fight channels again", () => {
        const arena = createScene()
        const last = arena.addEnemy(new TestMonster(arena.scene, 1))

        arena.frame(0)
        arena.frame(DRANHO_CHANNEL_TICK_MS / 2)
        const beam = currentBeam(arena)
        expect(beam?.destroyed).toBe(false)
        const drawsBeforeKill = beam?.draws ?? 0

        expect(() => arena.frame(DRANHO_CHANNEL_TICK_MS)).not.toThrow()
        arena.flushTimers()

        expect(last.active).toBe(false)
        expect(arena.scene.state).toBe("idle")
        expect(arena.outcomes).toEqual(["floor-defeated"])
        expect(beam?.draws).toBe(drawsBeforeKill)
        expectChannelReleased(arena)

        const fresh = arena.addEnemy(new TestMonster(arena.scene, 100_000))
        arena.startNextFight()
        arena.frame(0)
        arena.frame(DRANHO_CHANNEL_TICK_MS)

        expect(arena.dranho.target).toBe(fresh)
        expect(totalDamage(fresh)).toBeGreaterThan(0)
        expect(currentBeam(arena)?.destroyed).toBe(false)
        expect(arena.dranho.attackLocked).toBe(true)
    })

    it("Dranho damages a Bramble Vest holder without triggering thorns on channel ticks", () => {
        const arena = createScene()
        const thorny = arena.addEnemy(new TestMonster(arena.scene, 100_000))
        thorny.equipItem(new Bramblevest(arena.scene), true)
        thorny.refreshStats()
        arena.dranho.health = 1
        const retaliation = vi.spyOn(arena.dranho, "takeDamage")

        arena.frame(0)
        for (let tick = 0; tick < 2; tick++) {
            const before = thorny.health
            arena.frame(DRANHO_CHANNEL_TICK_MS)
            expect(thorny.health).toBeLessThan(before)
            expect(retaliation).not.toHaveBeenCalled()
            expect(arena.dranho.active).toBe(true)
            expect(arena.scene.state).toBe("fighting")
        }
    })

    it("Dranho killed by an enemy while channeling removes the beam at once, even though dead units stop updating", () => {
        const arena = createScene()
        const killer = arena.addEnemy(new TestMonster(arena.scene, 100_000))

        arena.frame(0)
        arena.frame(DRANHO_CHANNEL_TICK_MS / 2)
        expect(currentBeam(arena)?.destroyed).toBe(false)

        arena.dranho.takeDamage(arena.dranho.health * 10, killer, "true")
        arena.frame(DRANHO_CHANNEL_TICK_MS)

        expect(arena.dranho.active).toBe(false)
        expectChannelReleased(arena)
    })

    it("round ending from outside while channeling removes the beam and the locks", () => {
        const arena = createScene()
        arena.addEnemy(new TestMonster(arena.scene, 100_000))

        arena.frame(0)
        arena.frame(DRANHO_CHANNEL_TICK_MS / 2)
        expect(currentBeam(arena)?.destroyed).toBe(false)

        arena.scene.changeState("idle")
        arena.frame(DRANHO_CHANNEL_TICK_MS / 2)

        expectChannelReleased(arena)
    })
})

describe("Dranho combat flow when an ally invalidates the target between frames (real Night Edge)", () => {
    it("releases the beam and locks while no enemy is valid, then resumes on the same enemy with a fresh cadence", () => {
        const arena = createScene()
        const bearer = arena.addEnemy(new TestMonster(arena.scene, 100_000))
        bearer.equipItem(new Nightedge(arena.scene), true)
        bearer.refreshStats()

        arena.frame(0)
        arena.frame(DRANHO_CHANNEL_TICK_MS * 0.9)
        expect(currentBeam(arena)?.destroyed).toBe(false)
        expect(totalDamage(bearer)).toBe(0)

        // an ally's hit drops the bearer below the Night Edge threshold outside Dranho's update
        const ally = new TestMonster(arena.scene, 100)
        bearer.takeDamage(bearer.maxHealth * 0.5, ally, "true")
        expect(bearer.canBeTargeted).toBe(false)
        expect(arena.dranho.target).toBeUndefined()

        expect(() => arena.frame(DRANHO_CHANNEL_TICK_MS * 0.05)).not.toThrow()
        expectChannelReleased(arena)
        expect(arena.dranho.target).toBeUndefined()

        arena.frame(DRANHO_CHANNEL_TICK_MS)
        expectChannelReleased(arena)

        let guard = 0
        while (!bearer.canBeTargeted && guard++ < 100) arena.frame(DRANHO_CHANNEL_TICK_MS)
        arena.frame(0)
        expect(arena.dranho.target).toBe(bearer)

        const healthOnResume = bearer.health
        arena.frame(DRANHO_CHANNEL_TICK_MS * 0.2)
        expect(bearer.health).toBe(healthOnResume)
        expect(currentBeam(arena)?.destroyed).toBe(false)

        arena.frame(DRANHO_CHANNEL_TICK_MS)
        expect(bearer.health).toBeLessThan(healthOnResume)
    })
})

type Preset = (typeof GRAPHICS_PRESETS)[number]

function useGraphicsPreset(arena: Arena, preset: Preset) {
    const store = new Map<string, string>([[GRAPHICS_PRESET_STORAGE_KEY, preset]])
    const controller = new GraphicsQualityController({
        capabilities: { webgl: true },
        bus: { on() {}, off() {}, emit() {} },
        storage: {
            getItem: (key) => store.get(key) ?? null,
            setItem: (key, value) => void store.set(key, value),
            removeItem: (key) => void store.delete(key),
        },
        lights: { add: () => undefined, remove() {} },
    })
    Object.assign(arena.scene, { graphicsQuality: controller })
    return controller
}

/** Records the end point of every stroked path of the beam graphic. */
function trackBeamEnds(arena: Arena) {
    const ends: { x: number; y: number }[] = []
    const beam = currentBeam(arena) as unknown as Record<string, unknown>
    let last = { x: Number.NaN, y: Number.NaN }
    beam.lineTo = (x: number, y: number) => {
        last = { x, y }
        return beam
    }
    beam.strokePath = () => {
        ends.push(last)
        return beam
    }
    return ends
}

describe("Dranho channel under graphics presets (visual only)", () => {
    it("stops just beyond the range boundary and resumes with a fresh cadence", () => {
        const arena = createScene()
        const { dranho, frame } = arena
        const enemy = arena.addEnemy(new TestMonster(arena.scene, 100_000))
        dranho.target = enemy
        const edge = dranho.x + dranho.calculateAttackRange()
        enemy.teleportTo(edge, dranho.y)
        frame(DRANHO_CHANNEL_TICK_MS / 2)
        expect(currentBeam(arena)?.destroyed).toBe(false)
        enemy.teleportTo(edge + 0.01, dranho.y)
        frame(DRANHO_CHANNEL_TICK_MS)
        expectChannelReleased(arena)
        enemy.teleportTo(edge, dranho.y)
        frame(DRANHO_CHANNEL_TICK_MS / 2)
        expect(totalDamage(enemy)).toBe(0)
        frame(DRANHO_CHANNEL_TICK_MS / 2)
        expect(totalDamage(enemy)).toBeGreaterThan(0)
    })

    it.each(GRAPHICS_PRESETS)("%s: includes every active teammate even beyond the drawing cap", (preset) => {
        const arena = createScene()
        useGraphicsPreset(arena, preset)
        const { scene, dranho, frame } = arena
        const enemy = arena.addEnemy(new TestMonster(scene, 100_000))
        dranho.target = enemy
        const allies = Array.from({ length: GRAPHICS_PROFILES.high.dranho.allyFlowSources + 2 }, (_, i) => {
            const unit = new TestMonster(scene, 100)
            dranho.team.add(unit)
            unit.addStatValue("abilityPower", 10 * (i + 1))
            unit.update = () => {}
            return unit
        })
        const summon = new TestMonster(scene, 100)
        scene.playerTeam.minions.add(summon)
        summon.addStatValue("abilityPower", 9999)
        const damage = vi.spyOn(dranho, "calculateDamage")
        for (let i = 0; i < 2; i++) {
            frame(DRANHO_CHANNEL_TICK_MS)
            const active = allies.filter((a) => a.active)
            const average = active.reduce((s, a) => s + a.abilityPower, 0) / active.length
            expect(damage.mock.calls[i][0]).toBeCloseTo(calculateDranhoChannelDamage(dranho.abilityPower, average))
            allies[0].addStatValue("abilityPower", 3)
            allies[1].active = false
        }
    })
    function runChannel(preset: Preset) {
        const arena = createScene()
        useGraphicsPreset(arena, preset)
        const enemy = arena.addEnemy(new TestMonster(arena.scene, 1_000_000))
        const ticks: number[] = []
        let previous = totalDamage(enemy)
        const frameMs = DRANHO_CHANNEL_TICK_MS / 13
        for (let i = 0; i < 13 * 8; i++) {
            arena.frame(frameMs)
            const dealt = totalDamage(enemy)
            if (dealt !== previous) ticks.push(i)
            previous = dealt
        }
        return { damage: totalDamage(enemy), ticks, arena }
    }

    it("damage, cadence and tick timing are identical in every preset", () => {
        const results = GRAPHICS_PRESETS.map((preset) => runChannel(preset))
        const [reference] = results
        expect(reference.ticks.length).toBeGreaterThan(0)
        for (const result of results) {
            expect(result.damage).toBe(reference.damage)
            expect(result.ticks).toEqual(reference.ticks)
        }
    })

    it.each(GRAPHICS_PRESETS)("%s: every beam stroke ends on the current target, also after a target switch", (preset) => {
        const arena = createScene()
        useGraphicsPreset(arena, preset)
        const first = arena.addEnemy(new TestMonster(arena.scene, 1_000_000))
        arena.frame(0)
        arena.frame(16)
        expect(arena.dranho.target).toBe(first)

        let ends = trackBeamEnds(arena)
        arena.frame(16)
        expect(ends.length).toBeGreaterThanOrEqual(GRAPHICS_PROFILES[preset].dranho.beamStrands)
        expect(ends.every((end) => end.x === first.x && end.y === first.y - 18)).toBe(true)

        const second = arena.addEnemy(new TestMonster(arena.scene, 1_000_000))
        second.teleportTo(first.x + 40, first.y + 30)
        arena.dranho.target = second
        arena.frame(16)
        arena.frame(16)
        ends = trackBeamEnds(arena)
        arena.frame(16)
        expect(ends.length).toBeGreaterThan(0)
        expect(ends.every((end) => end.x === second.x && end.y === second.y - 18)).toBe(true)
    })

    it("cheaper presets stroke fewer beam paths per frame", () => {
        const strokes = GRAPHICS_PRESETS.map((preset) => {
            const arena = createScene()
            useGraphicsPreset(arena, preset)
            arena.addEnemy(new TestMonster(arena.scene, 1_000_000))
            arena.frame(0)
            arena.frame(16)
            const ends = trackBeamEnds(arena)
            arena.frame(16)
            return ends.length
        })
        const [low, normal, high] = strokes
        expect(low).toBeLessThanOrEqual(normal)
        expect(normal).toBeLessThanOrEqual(high)
        expect(low).toBeLessThan(high)
    })

    it("the ally AP-flow list is rebuilt on an interval, not every frame", () => {
        const arena = createScene()
        useGraphicsPreset(arena, "high")
        arena.addEnemy(new TestMonster(arena.scene, 1_000_000))
        const frameMs = 16
        const frames = Math.ceil((DRANHO_ALLY_FLOW_REFRESH_MS * 4) / frameMs)
        for (let i = 0; i < frames; i++) arena.frame(frameMs)

        expect(arena.dranho.allyFlowRefreshCount).toBeGreaterThan(0)
        expect(arena.dranho.allyFlowRefreshCount).toBeLessThanOrEqual(Math.ceil((frames * frameMs) / DRANHO_ALLY_FLOW_REFRESH_MS) + 1)
        expect(arena.dranho.allyFlowRefreshCount).toBeLessThan(frames)
    })

    it("Econômico draws no ally AP flow and both channel graphics are released when the channel ends", () => {
        const arena = createScene()
        useGraphicsPreset(arena, "low")
        const enemy = arena.addEnemy(new TestMonster(arena.scene, 1))
        for (let i = 0; i < 40 && arena.scene.state === "fighting"; i++) arena.frame(DRANHO_CHANNEL_TICK_MS)
        arena.flushTimers()

        expect(enemy.active).toBe(false)
        expect(arena.dranho.allyFlowRefreshCount).toBe(0)
        expectChannelReleased(arena)
    })
})
