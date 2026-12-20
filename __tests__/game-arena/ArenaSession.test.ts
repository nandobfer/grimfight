import { afterEach, expect, it, vi } from "vitest"
import type { Game } from "../../src/game/scenes/Game"
import { ArenaDebugSession } from "../../src/game/systems/Arena/ArenaDebugSession"
import { RunProgression } from "../../src/game/systems/Run/RunProgression"
import { arenas } from "../../src/game/systems/Arena/ArenaPresets"
import { areRunStorageWritesSuspended, setRunStorageWritesSuspended } from "../../src/game/tools/RunStorage"

vi.mock("../../src/game/systems/Arena/ArenaDebugScenario", () => ({}))

afterEach(() => {
    vi.unstubAllGlobals()
    setRunStorageWritesSuspended(false)
})

function setup() {
    const session = new ArenaDebugSession()
    let seed = "original"
    const state = (next?: string) => (seed = next ?? seed)
    vi.stubGlobal("Phaser", { Math: { RND: { state } } })
    const storage = new Map([["progress", '{"floor":3}']])
    vi.stubGlobal("localStorage", { getItem: (key: string) => storage.get(key) ?? null })
    const unit = { boardX: 383, boardY: 535.96, level: 1, id: "unit", items: ["bow"] }
    const game = {
        runProgression: new RunProgression(),
        canPrepare: () => true,
        isDebugSessionActive: () => false,
        saveRunBeforeArenaTest: vi.fn(() => true),
        encounterReplay: { seed: 51, limit: 7, random: "before floor" },
        grid: { geometry: () => session.geometry.grid },
        playerTeam: { getChildren: () => [{ getDto: () => unit, merging: false }], bench: { characters: [] }, store: { items: [] } },
        enemyTeam: { getChildren: () => [{}] },
        getProgress: () => ({ floor: 3 }),
        cancelPendingDrags: vi.fn(),
        cancelItemDrags: vi.fn(),
        setManualGameSpeed: vi.fn(),
        scene: { restart: vi.fn() },
    }
    const apply = (index: number) => session.apply(game as unknown as Game, arenas[index] ?? null, 2)
    return { game, session, state, storage, apply, unit }
}

it('isolates Fate Sorcery from board, progress and subsequent rolls',()=>{
 const {session,game,storage,state,apply}=setup()
 session.apply(game as unknown as Game,arenas[0],2,false,session.appearance,true)
 session.ready()
 expect(areRunStorageWritesSuspended()).toBe(true)
 state('demo')
 expect(storage.get('progress')).toBe('{"floor":3}')
 apply(-1)
 session.ready()
 expect(state()).toBe('original')
 expect(session.active).toBe(false)
 expect(game.saveRunBeforeArenaTest).toHaveBeenCalledOnce()
})

it("keeps the visual selection across resizes and restores the pre-test appearance", () => {
    const { session, game, apply } = setup()
    const original = session.appearance
    const chosen = { theme: "infernal-throne", seed: 5 } as const
    session.apply(game as unknown as Game, arenas[1], 2, false, chosen)
    session.ready()
    apply(2)
    session.ready()
    expect(session.appearance).toEqual(chosen)
    expect(session.restoreAppearance).toEqual(original)
    apply(-1)
    session.ready()
    expect(session.appearance).toEqual(original)
})

it("rejects invalid visual seeds before preparation is committed", () => {
    const { session, game } = setup()
    const { geometry, appearance } = session
    for (const seed of [-1, 1.1, NaN, Infinity, 2 ** 32]) {
        expect(() => session.apply(game as unknown as Game, arenas[1], 2, false, { theme: "infernal-throne", seed })).toThrow(/seed/)
    }
    expect(session.geometry).toBe(geometry)
    expect(session.appearance).toBe(appearance)
    expect(game.saveRunBeforeArenaTest).not.toHaveBeenCalled()
    expect(game.scene.restart).not.toHaveBeenCalled()
})

it("does not suspend, cancel gestures or restart on a failed commit or pending resolution", () => {
    const { game, apply, session } = setup()
    game.canPrepare = () => false
    expect(() => apply(1)).toThrow()
    expect(game.saveRunBeforeArenaTest).not.toHaveBeenCalled()
    game.canPrepare = () => true
    game.saveRunBeforeArenaTest.mockReturnValue(false)
    expect(() => apply(2)).toThrow()
    expect(game.scene.restart).not.toHaveBeenCalled()
    expect(game.cancelPendingDrags).not.toHaveBeenCalled()
    expect(session.active || areRunStorageWritesSuspended()).toBe(false)
})

it.each([5, 10])("restores only the original pending choices from floor %i", (floor) => {
    const { game, apply, session, storage } = setup()
    const run = game.runProgression
    run.floor = floor
    const original = { name: "caster" }
    if (floor === 5) {
        run.offerAugments([original])
        run.rerollAugment(0, original, () => ({ name: "critical" }))
    } else {
        run.offerItemChoice(["bow", "vest"])
        run.offerItemChoice(["rod"], "augment")
    }
    const progress = { floor, pendingItemChoices: run.pendingItemChoices }
    game.getProgress = () => progress
    storage.set("progress", JSON.stringify(progress))
    apply(1)
    expect(session.writer().read("progress").value).toEqual(progress)
    session.ready()
    session.writer().request("progress", () => JSON.stringify({ floor }))
    run.startNewRun()
    run.offerItemChoice(["sword"])
    apply(-1)
    expect(session.choices?.floor).toBe(floor)
    if (floor === 5) expect(session.choices?.augments).toEqual({ offers: [{ name: "critical" }], rerolled: [0] })
    else expect(session.writer().read("progress").value).toEqual(progress)
    session.ready()
    expect(session.choices).toBeUndefined()
})

it.each([false, true])("isolates serialized gear and restores the random stream after reconstruction (another tab: %s)", (otherTab) => {
    const { game, apply, session, state, storage, unit } = setup()
    apply(2)
    expect(() => apply(1)).toThrow()
    unit.items.length = 0
    const writer = session.writer()
    expect(writer.read("characters").value).toMatchObject([{ id: "unit", items: ["bow"] }])
    session.ready()
    expect(areRunStorageWritesSuspended()).toBe(true)
    writer.request("progress", () => '{"floor":10}')
    state("after battle")
    if (otherTab) storage.set("progress", '{"floor":8}')
    apply(-1)
    expect(session.writer().read("progress").value).toEqual({ floor: otherTab ? 8 : 3 })
    expect(session.replay).toBe(otherTab ? undefined : game.encounterReplay)
    expect(Boolean(session.choices)).toBe(!otherTab)
    state("after reconstruction")
    session.ready()
    expect(state()).toBe("original")
    expect(game.setManualGameSpeed).toHaveBeenCalledWith(2)
    expect(session.active).toBe(false)
})
