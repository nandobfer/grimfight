import { describe, expect, it, vi } from "vitest"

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
import { DRANHO_CHANNEL_TICK_MS } from "../../src/game/creature/classes/DranhoChannel"
import { Slime, slimeSplitHealthThreshold } from "../../src/game/creature/monsters/Slime"
import { Monster } from "../../src/game/creature/monsters/Monster"
import { BattleTimer } from "../../src/game/systems/BattleTimer"
import { Nightedge } from "../../src/game/systems/Items/completed/Nightedge"
import { Bramblevest } from "../../src/game/systems/Items/completed/Bramblevest"
import { permissive } from "../support/phaserRuntimeStub"
import { FakeAnimationManager } from "../support/fakeAnimationManager"

type Timer = { at: number; callback: () => void; removed: boolean }

type FakeGraphic = { destroyed: boolean; draws: number }

class TestMonster extends Monster {
    constructor(scene: Game, baseMaxHealth: number) {
        super(scene, "test-monster")
        this.baseMaxHealth = baseMaxHealth
    }
}

function createGraphic(): FakeGraphic & Record<string, unknown> {
    const graphic = permissive({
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
        grid: permissive({ worldToCell: () => undefined, updateCharacterCount() {} }),
        add: permissive({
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

    it("Dranho dying from Bramble Vest thorns triggered by his own channel tick removes the beam and the locks", () => {
        const arena = createScene()
        const thorny = arena.addEnemy(new TestMonster(arena.scene, 100_000))
        thorny.equipItem(new Bramblevest(arena.scene), true)
        thorny.refreshStats()
        arena.dranho.health = 1

        arena.frame(0)
        expect(() => arena.frame(DRANHO_CHANNEL_TICK_MS)).not.toThrow()
        arena.flushTimers()

        expect(arena.dranho.active).toBe(false)
        expect(arena.scene.state).toBe("idle")
        expect(arena.outcomes).toEqual(["player-defeated"])
        expectChannelReleased(arena)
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
