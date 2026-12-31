import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { FakeGroup, FakeScene } from "../support/fakePhaser"

vi.mock("phaser", async () => (await import("../support/fakePhaser")).fakePhaserModule)
// Floor generation is outside this flow; the next floor is built empty so the round resolution runs for real.
vi.mock("../../src/game/tools/Encounter", () => ({ generateEncounter: () => ({ monsters: [], isBoss: false }) }))

// The creature, item and monster registries import each other; load them in an order that resolves the cycles.
await import("../../src/game/creature/classes/Banguela")
await import("../../src/game/systems/Items/ItemRegistry")
await import("../../src/game/creature/monsters/MonsterRegistry")
const { CharacterRegistry } = await import("../../src/game/creature/CharacterRegistry")
const { Game } = await import("../../src/game/scenes/Game")
const { DamageChart } = await import("../../src/game/tools/DamageChart")
const { BattleTimer } = await import("../../src/game/systems/BattleTimer")

const FRAME_MS = 16

const unit = (id: string) => ({ id, name: id, level: 1 }) as never

/**
 * A real Game instance (round resolution, game over and hydration methods untouched) with a real DamageChart.
 * Only collaborators outside the Recount flow are doubles: rewards, persistence and floor building.
 */
function createGame(outcome: "victory" | "defeat", playerLives = 3) {
    const scene = new FakeScene()
    const hero = unit("hero")
    const members = [hero]
    const enemies = Object.assign(new FakeGroup(), { augments: new Map(), isWiped: () => outcome === "victory", reset: vi.fn() })

    const playerTeam = {
        augments: new Map(),
        isWiped: () => outcome === "defeat",
        reset: vi.fn(),
        grantFloorReward: vi.fn(),
        grantDefeatConsolation: vi.fn(),
        getChildren: () => members,
        getLength: () => members.length,
        clear: () => {
            members.length = 0
        },
        add: (member: never) => members.push(member),
        normalizeBoardPlacements: () => false,
        saveCurrentCharacters: vi.fn(),
        bench: { clear: vi.fn(), reconcileWithBoard: vi.fn() },
        store: { shuffleInitial: vi.fn() },
        damageChart: undefined as unknown as InstanceType<typeof DamageChart>,
    }
    playerTeam.damageChart = new DamageChart(playerTeam as never)

    const game = Object.create(Game.prototype) as InstanceType<typeof Game>
    Object.assign(game, {
        state: "fighting",
        floor: 2,
        playerLives,
        endingRound: false,
        fastVictory: false,
        manualGameSpeed: 1,
        combatClock: scene.combatClock,
        claimedItemChoiceFloors: new Set<number>(),
        inventory: new Set(),
        battleTimer: new BattleTimer(),
        battleTimerHud: { update: () => undefined },
        grid: { updateCharacterCount: () => undefined },
        anims: { globalTimeScale: 1 },
        children: { list: [] },
        time: scene.time,
        tweens: scene.tweens,
        physics: scene.physics,
        events: scene.events,
        perRoundFx: scene.perRoundFx,
        projectiles: scene.projectiles,
        enemyTeam: enemies,
        playerTeam,
        saveProgress: vi.fn(),
        saveRecord: vi.fn(),
        savePlayerCharacters: vi.fn(),
        getSavedCharacters: () => [],
        resetAugments: vi.fn(),
        emitProgress: vi.fn(),
        clearFloor: vi.fn(),
        buildFloor: vi.fn(),
    })

    return { scene, game, hero, chart: playerTeam.damageChart }
}

const total = (chart: InstanceType<typeof DamageChart>, kind: "damage" | "healing", id: string) =>
    chart.getState()[kind].find((meter) => meter.character.id === id)?.total ?? 0

describe("Recount across the round flow", () => {
    beforeEach(() => {
        vi.useFakeTimers()
    })

    afterEach(() => {
        vi.useRealTimers()
        vi.restoreAllMocks()
    })

    it("publishes the final totals including what the lethal action records after ending the round", () => {
        const { scene, game, hero, chart } = createGame("victory")
        const listener = vi.fn()
        chart.subscribe(listener)

        // A killing blow ends the round from inside the attack; the attacker then grants its shield (Freud's Sharp Mind).
        chart.plotDamage(hero, 40, "normal", "Attack")
        game.finishRound()
        chart.plotHealing(hero, 12, "shielded", "Sharp Mind")

        // Only the deferred resolution runs; the batch interval never elapses.
        scene.frame(FRAME_MS)

        expect(game.state).toBe("idle")
        expect(listener).toHaveBeenCalledTimes(1)
        expect(total(chart, "damage", "hero")).toBe(40)
        expect(total(chart, "healing", "hero")).toBe(12)
        expect(vi.getTimerCount()).toBe(0)
    })

    it("keeps the last fight after losing the final life until the next fight starts", () => {
        vi.spyOn(CharacterRegistry, "random").mockReturnValue(unit("newcomer"))
        const { scene, game, hero, chart } = createGame("defeat", 1)

        chart.plotDamage(hero, 25, "fire", "Fireball")
        chart.plotHealing(hero, 8, "healed", "Mend")
        game.finishRound()
        scene.frame(FRAME_MS)

        // Game over ran for real: the run was reset and a new first character was created.
        expect(game.playerLives).toBeGreaterThan(0)
        expect(game.playerTeam.getChildren().map((member) => member.id)).toEqual(["newcomer"])

        // Reopening the collapsed panel during the next preparation still shows the lost fight.
        const unsubscribe = chart.subscribe(() => {})
        expect(total(chart, "damage", "hero")).toBe(25)
        expect(total(chart, "healing", "hero")).toBe(8)
        unsubscribe()

        game.startRound = Game.prototype.startRound
        Object.assign(game, { startBattleTimer: vi.fn(), cancelPendingDrags: vi.fn(), cancelItemDrags: vi.fn(), state: "idle" })
        game.startRound()
        chart.subscribe(() => {})
        expect(chart.getState().damage.map((meter) => [meter.character.id, meter.total])).toEqual([["newcomer", 0]])
        expect(chart.getState().healing).toEqual([])
    })
})
