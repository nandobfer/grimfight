import { expect, it, vi } from "vitest"
import { EventEmitter } from "node:events"
vi.mock("phaser", async () => (await import("../support/fakePhaser")).fakePhaserModule)
await import("../support/fakePhaser")
const { Game } = await import("../../src/game/scenes/Game")
const { ItemRegistry } = await import("../../src/game/systems/Items/ItemRegistry")
const { PlayerTeam } = await import("../../src/game/creature/character/PlayerTeam")
import { BattleTimer } from "../../src/game/systems/BattleTimer"

function scene(lives: number, won: boolean) {
    const progression = { start: vi.fn(), victory: vi.fn(), loss: vi.fn(), grantLoot: vi.fn(), reward: vi.fn() }
    const defer: Array<() => void> = []
    const game = Object.assign(Object.create(Game.prototype), {
        state: "idle", events: new EventEmitter(), audioDirector: { progression },
        time: { delayedCall: (_: number, cb: () => void) => defer.push(cb) },
        battleTimer: new BattleTimer(), battleTimerHud: { update: vi.fn() },
        changeState(state: string) { this.state = state },
        applyGameSpeed: vi.fn(), clearFloor: vi.fn(), buildFloor: vi.fn(),
        isDebugSessionActive: () => false, spawnItems: vi.fn(), saveProgress: vi.fn(),
        resetFloor: vi.fn(), gameOver: vi.fn(),
        enemyTeam: { reset: vi.fn(), isWiped: () => won },
        playerTeam: {
            getChildren: () => [], reset: vi.fn(), isWiped: () => true,
            grantFloorReward: vi.fn(), grantDefeatConsolation: vi.fn(),
            damageChart: { reset: vi.fn(), flush: vi.fn() },
        },
    }) as InstanceType<typeof Game>
    game.playerLives = lives
    game.floor = 1
    return { game, progression, defer }
}

it("aceita uma largada e só sinaliza vitória após resolver a eliminação simultânea", () => {
    const {game, progression, defer} = scene(2,true)
    expect(game.startRound()).toBe(true)
    expect(game.startRound()).toBe(false)
    expect(progression.start).toHaveBeenCalledOnce()
    game.finishRound()
    game.finishRound()
    expect(game.startRound()).toBe(false)
    expect(progression.victory).not.toHaveBeenCalled()
    defer[0]()
    defer[0]()
    expect(game.floor).toBe(2)
    expect(progression.grantLoot).toHaveBeenCalledOnce()
    expect(progression.victory).toHaveBeenCalledOnce()
    expect(progression.loss).not.toHaveBeenCalled()
})

it.each([1,2])("usa o retorno real da perda com %i vida(s)", lives => {
    const {game, progression, defer} = scene(lives,false)
    game.startRound()
    game.finishRound()
    defer[0]()
    expect(progression.loss).toHaveBeenCalledExactlyOnceWith(lives === 1)
    expect(progression.victory).not.toHaveBeenCalled()
})

it("cancelamento antes da resolução e resgate inválido são silenciosos", () => {
    const {game, progression, defer} = scene(1,true)
    game.startRound()
    game.finishRound()
    game.roundFlow.abandonPending()
    defer[0]()
    expect(game.claimItemChoice("floor","old","sword")).toBe(false)
    expect(progression.reward).not.toHaveBeenCalled()
    expect(progression.victory).not.toHaveBeenCalled()
})

it("resgatar uma oferta restaurada sinaliza somente a primeira concessão", () => {
    const {game, progression} = scene(1,true)
    Object.assign(game, { addItemToBag: vi.fn(), presentItemChoice: vi.fn() })
    const create = vi.spyOn(ItemRegistry,"create").mockReturnValue({} as ReturnType<typeof ItemRegistry.create>)
    try {
        const {id} = game.runProgression.offerItemChoice(["sword"])
        expect(progression.reward).not.toHaveBeenCalled()
        expect(game.claimItemChoice("floor",id,"sword")).toBe(true)
        expect(game.claimItemChoice("floor",id,"sword")).toBe(false)
        expect(progression.reward).toHaveBeenCalledOnce()
    } finally { create.mockRestore() }
})

it("aguarda as duas chegadas e a evolução da fusão antes de sinalizar o nível", () => {
    const pending: Array<() => void> = []
    const level = vi.fn()
    const team = Object.assign(Object.create(PlayerTeam.prototype), {
        scene: {
            audioDirector: {level,play:vi.fn()}, input: {setDraggable: vi.fn()},
            tweens: {add: ({onComplete}: {onComplete: () => void}) => pending.push(onComplete)},
        },
        resetTraits: vi.fn(), refreshAllStats: vi.fn(), saveAndEmit: vi.fn(),
    })
    const unit = () => ({
        disableInteractive: vi.fn(), setInteractive: vi.fn(), levelUp: vi.fn(),
        items: [], destroy: vi.fn(), x: 0, y: 0, scale: 1,
    })
    const keep = unit()
    team.mergeTriplet(keep,[unit(),unit()])
    pending.shift()!()
    pending.shift()!()
    expect(level).not.toHaveBeenCalled()
    pending.shift()!()
    expect(level).toHaveBeenCalledOnce()
    expect(keep.levelUp.mock.invocationCallOrder[0]).toBeLessThan(level.mock.invocationCallOrder[0])
})
