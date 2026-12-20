/**
 * Board counter through the real entry points: the real Game scene methods (`update`,
 * `changeState`, `flushCharacterCount`), the real PlayerTeam / CharacterStore / Bench flows
 * and the real Grid counter, with Phaser replaced by test doubles. The counter text is a
 * fake Phaser Text that records every write.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { CharacterDto } from "../../src/game/creature/character/Character"
import type { StoreItem } from "../../src/game/creature/character/CharacterStore"
import { BoardGeometry, cellToCenter, playerCellOrder } from "../../src/game/creature/character/BoardPlacement"

vi.mock("phaser", async () => (await import("../support/fakePhaser")).fakePhaserModule)
vi.mock("../../src/game/tools/DamageChart", () => ({ DamageChart: class {} }))
vi.mock("../../src/game/systems/Traits/TraitsRegistry", () => ({ TraitsRegistry: { compTraits: () => [] } }))
const registry = vi.hoisted(() => ({ load: vi.fn(), create: vi.fn(), random: vi.fn() }))
vi.mock("../../src/game/creature/CharacterRegistry", () => ({ CharacterRegistry: registry }))

type Fake = ReturnType<typeof makeUnit>

/** Minimal Phaser Group: membership, active count and removal on destroy. */
class TestGroup {
    scene: unknown
    children: Fake[] = []
    constructor(scene: unknown) {
        this.scene = scene
    }
    add(child: Fake) {
        if (!this.children.includes(child)) this.children.push(child)
        child.groups.add(this)
        return this
    }
    remove(child: Fake) {
        this.children = this.children.filter((candidate) => candidate !== child)
        child.groups.delete(this)
        return this
    }
    contains(child: Fake) {
        return this.children.includes(child)
    }
    getChildren() {
        return this.children
    }
    countActive() {
        return this.children.filter((child) => child.active).length
    }
    getLength() {
        return this.children.length
    }
    clear() {
        for (const child of [...this.children]) child.groups.delete(this)
        this.children = []
        return this
    }
}

await import("../support/fakePhaser")
;(globalThis as unknown as { Phaser: { GameObjects: Record<string, unknown> } }).Phaser.GameObjects.Group = TestGroup

await import("../../src/game/systems/Items/ItemRegistry")
await import("../../src/game/creature/monsters/MonsterRegistry")
const { Game } = await import("../../src/game/scenes/Game")
const { Grid } = await import("../../src/game/tools/Grid")
const { PlayerTeam } = await import("../../src/game/creature/character/PlayerTeam")
const { CharacterCountLabel, CharacterCountRefresh } = await import("../../src/game/ui/characterCountView")
const { Character } = await import("../../src/game/creature/character/Character")

const geometry: BoardGeometry = { left: 0, top: 0, cellW: 10, cellH: 10, cols: 5, rows: 6, allowedRowStart: 3 }
const cells = playerCellOrder(geometry)

function makeUnit(scene: unknown, options: { id: string; name?: string; level?: number; cell?: number }) {
    const position = options.cell === undefined ? { x: 0, y: 0 } : cellToCenter(geometry, cells[options.cell])
    const unit = {
        id: options.id,
        name: options.name ?? options.id,
        level: options.level ?? 1,
        boardX: position.x,
        boardY: position.y,
        x: position.x,
        y: position.y,
        active: true,
        merging: false,
        scale: 1,
        baseMaxHealth: 1,
        baseAttackDamage: 1,
        baseAbilityPower: 1,
        levelBadge: { setValue: vi.fn() },
        emitSelf: vi.fn(),
        advanceProfile() {
            Character.prototype.advanceProfile.call(unit as never)
        },
        /** The real Character.levelUp (level, stats, reset and board counter invalidation). */
        levelUp() {
            Character.prototype.levelUp.call(unit as never)
        },
        scene: scene as unknown,
        team: undefined as unknown,
        items: new Set<never>(),
        groups: new Set<TestGroup>(),
        body: { reset: vi.fn(), enable: true },
        setPosition(x: number, y: number) {
            unit.x = x
            unit.y = y
            return unit
        },
        reset() {
            if (unit.boardX && unit.boardY) unit.setPosition(unit.boardX, unit.boardY)
        },
        refreshStats: vi.fn(),
        onPlacementChange: vi.fn(),
        cancelPendingDrag: vi.fn(),
        resetMouseEvents: vi.fn(),
        disableInteractive: vi.fn(),
        setInteractive: vi.fn(),
        getDto(): CharacterDto {
            return { id: unit.id, name: unit.name, level: unit.level, boardX: unit.boardX, boardY: unit.boardY, abilityDescription: "", baseCritDamageMultiplier: 1, items: [] }
        },
        unequipItem: vi.fn(),
        discard() {
            unit.destroy()
        },
        destroy() {
            unit.groups.forEach((group) => group.remove(unit))
            unit.scene = undefined
        },
    }
    return unit
}

const localData = new Map<string, string>()

function dtoFor(id: string, name = id, level = 1): CharacterDto {
    return { id, name, level, boardX: 0, boardY: 0, abilityDescription: "", baseCritDamageMultiplier: 1, items: [] }
}

function makeText() {
    const text = {
        value: "",
        color: "",
        visible: false,
        setText: vi.fn((value: string) => void (text.value = value)),
        setColor: vi.fn((color: string) => void (text.color = color)),
        setVisible: vi.fn((visible: boolean) => void (text.visible = visible)),
    }
    return text
}

// A saved, non-empty store keeps CharacterStore from shuffling through the registry.
function setup(offers: StoreItem[] = [{ character: dtoFor("offer", "offered"), cost: 1, sold: false }]) {
    localData.set("store", JSON.stringify(offers))
    const text = makeText()
    const tweenQueue: Array<{ onComplete?: () => void }> = []

    const game = Object.assign(Object.create(Game.prototype), {
        state: "idle",
        isHydratingSavedRun: false,
        max_bench_size: Infinity,
        playerGold: 100,
        tweens: { add: vi.fn((config: { onComplete?: () => void }) => void tweenQueue.push(config)) },
        input: { setDraggable: vi.fn() },
        add: { existing: vi.fn() },
        events: { emit: vi.fn() },
        inventory: { add: vi.fn(), delete: vi.fn() },
        characterCountRefresh: new CharacterCountRefresh(),
        battleTimer: { tick: () => false },
        battleTimerHud: { update: vi.fn() },
        changePlayerGold: vi.fn((gold: number) => void (game.playerGold = gold)),
        savePlayerCharacters: vi.fn(),
        saveProgress: vi.fn(),
    }) as InstanceType<typeof Game>

    const overlay = { visible: false, setVisible: vi.fn((visible: boolean) => void (overlay.visible = visible)) }
    const grid = Object.assign(Object.create(Grid.prototype), {
        scene: game,
        overlay,
        redrawOverlay: vi.fn(),
        characterCountLabel: new CharacterCountLabel(text),
        characterCountColors: { available: "available", full: "full" },
        geometry: () => geometry,
        hideHighlight: vi.fn(),
    }) as InstanceType<typeof Grid>
    game.grid = grid

    const team = new PlayerTeam(game, true)
    game.playerTeam = team
    // the scene loads the saved bench and store when it loads the run
    team.bench.load()
    team.store.load()

    /** One scene frame, as Phaser runs it. */
    const frame = () => game.update(0, 1000 / 144)
    const flushTweens = () => {
        while (tweenQueue.length > 0) tweenQueue.shift()!.onComplete?.()
    }
    /** Completes only the oldest queued tween (tweens it queues wait for the next call). */
    const runNextTween = () => tweenQueue.shift()!.onComplete?.()
    const pendingTweens = () => tweenQueue.length
    const writes = () => text.setText.mock.calls.length + text.setColor.mock.calls.length + text.setVisible.mock.calls.length

    return { game, grid, team, text, overlay, frame, flushTweens, runNextTween, pendingTweens, writes }
}

beforeEach(() => {
    localData.clear()
    vi.stubGlobal("localStorage", {
        getItem: (key: string) => localData.get(key) ?? null,
        setItem: (key: string, value: string) => void localData.set(key, value),
        removeItem: (key: string) => void localData.delete(key),
    })
    vi.spyOn(console, "error").mockImplementation(() => undefined)
    registry.load.mockReset()
})

afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
})

const shown = (text: ReturnType<typeof makeText>) => ({ text: text.value, visible: text.visible })

describe("board counter refreshed by the real game flows", () => {
    it("shows the loaded board on the first frame and writes nothing while the board rests", () => {
        const { team, game, text, frame, writes } = setup()
        team.add(makeUnit(game, { id: "a", cell: 0 }) as never)

        frame()
        expect(shown(text)).toEqual({ text: `1 / ${game.max_characters_in_board}`, visible: true })

        const afterFirst = writes()
        for (let index = 0; index < 144; index++) frame()
        expect(writes()).toBe(afterFirst)
    })

    it("buying a unit updates the counter on the next frame", () => {
        const { team, game, text, frame } = setup([{ character: dtoFor("bought"), cost: 1, sold: false }])
        registry.load.mockImplementation((dto: CharacterDto) => makeUnit(game, { id: dto.id, name: dto.name }))
        team.add(makeUnit(game, { id: "a", cell: 0 }) as never)
        frame()

        team.store.buy(team.store.items[0].character.id,{kind:"board",cell:cells[1]})
        frame()
        expect(text.value).toBe(`2 / ${game.max_characters_in_board}`)
    })

    it("selling a unit updates the counter on the next frame", () => {
        const { team, game, text, frame } = setup()
        team.add(makeUnit(game, { id: "a", cell: 0 }) as never)
        const sold = makeUnit(game, { id: "b", cell: 1 })
        team.add(sold as never)
        frame()
        expect(text.value).toBe(`2 / ${game.max_characters_in_board}`)

        team.store.sell(sold as never)
        frame()
        expect(text.value).toBe(`1 / ${game.max_characters_in_board}`)
    })

    it("benching a unit updates the counter on the next frame", () => {
        const { team, game, text, frame } = setup()
        team.add(makeUnit(game, { id: "a", cell: 0 }) as never)
        const benched = makeUnit(game, { id: "b", cell: 1 })
        team.add(benched as never)
        frame()

        expect(team.benchCharacter(benched as never)).toBe(true)
        frame()
        expect(text.value).toBe(`1 / ${game.max_characters_in_board}`)
    })

    it("merging copies updates count and board limit on the next frame", () => {
        const { team, game, text, frame, flushTweens } = setup()
        for (const [index, id] of ["a", "b", "c"].entries()) team.add(makeUnit(game, { id, name: "dracula", cell: index }) as never)
        flushTweens()
        expect(team.getChildren()).toHaveLength(1)

        frame()
        expect(text.value).toBe(`1 / ${game.max_characters_in_board}`)
    })

    it("the keeper levelling up at the end of a merge raises the limit on the next frame, with no board change", () => {
        const { team, game, text, frame, runNextTween, pendingTweens } = setup()
        for (const [index, id] of ["a", "b", "c"].entries()) team.add(makeUnit(game, { id, name: "dracula", cell: index }) as never)

        // Donors fly into the keeper; they are only consumed with the level up, at the end.
        const donorTweens = pendingTweens()
        for (let index = 0; index < donorTweens; index++) runNextTween()
        expect(team.getChildren()).toHaveLength(3)
        const limitBefore = game.max_characters_in_board
        frame()
        expect(text.value).toBe(`3 / ${limitBefore}`)

        // The pop animation ends: donors leave and the keeper levels up in the same step.
        expect(pendingTweens()).toBe(1)
        runNextTween()
        expect(team.getChildren()).toHaveLength(1)
        const [keeper] = team.getChildren()
        const limitAfterMerge = game.max_characters_in_board
        expect(limitAfterMerge).toBeGreaterThan(limitBefore)
        frame()
        expect(text.value).toBe(`1 / ${limitAfterMerge}`)
        frame()

        // A level up alone (the real Character.levelUp, no composition change) refreshes the counter too.
        const levelBefore = keeper.level
        keeper.levelUp()
        expect(keeper.level).toBeGreaterThan(levelBefore)
        expect(game.max_characters_in_board).toBeGreaterThan(limitAfterMerge)
        frame()
        expect(text.value).toBe(`1 / ${game.max_characters_in_board}`)
    })

    it("a unit added while a saved run hydrates (no reset) updates the counter on the next frame", () => {
        const { team, game, text, frame } = setup()
        frame()
        game.isHydratingSavedRun = true
        team.add(makeUnit(game, { id: "saved", cell: 0 }) as never)
        game.isHydratingSavedRun = false

        frame()
        expect(text.value).toBe(`1 / ${game.max_characters_in_board}`)
    })

    it("a unit destroyed outside the store and bench flows (group removal) updates the counter", () => {
        const { team, game, text, frame } = setup()
        team.add(makeUnit(game, { id: "a", cell: 0 }) as never)
        const gone = makeUnit(game, { id: "b", cell: 1 })
        team.add(gone as never)
        frame()

        gone.destroy()
        frame()
        expect(text.value).toBe(`1 / ${game.max_characters_in_board}`)
    })

    it("entering combat hides it and returning to the preparation shows it again", () => {
        const { team, game, text, frame } = setup()
        team.add(makeUnit(game, { id: "a", cell: 0 }) as never)
        frame()

        game.state = "fighting"
        game.invalidateCharacterCount()
        frame()
        expect(text.visible).toBe(false)

        game.changeState("idle")
        frame()
        expect(text.visible).toBe(true)
    })

    it("a full board is shown only while a drag shows the overlay", () => {
        const { team, game, grid, text, frame } = setup()
        let cell = 0
        while (team.countActive() < game.max_characters_in_board) team.add(makeUnit(game, { id: `u${cell}`, name: `n${cell}`, cell: cell++ }) as never)
        frame()
        expect(text.visible).toBe(false)

        grid.showDropOverlay()
        expect(shown(text)).toEqual({ text: `${team.countActive()} / ${game.max_characters_in_board}`, visible: true })
        expect(text.color).toBe("full")

        grid.hideDropOverlay()
        frame()
        expect(text.visible).toBe(false)
    })

    it("does nothing without a change even when the scene has a board (no flush without invalidation)", () => {
        const { team, game, frame, writes } = setup()
        team.add(makeUnit(game, { id: "a", cell: 0 }) as never)
        frame()
        const updateSpy = vi.spyOn(game.grid, "updateCharacterCount")

        frame()
        frame()
        expect(updateSpy).not.toHaveBeenCalled()

        game.invalidateCharacterCount()
        frame()
        frame()
        expect(updateSpy).toHaveBeenCalledTimes(1)
        expect(writes()).toBeGreaterThan(0)
    })
})
