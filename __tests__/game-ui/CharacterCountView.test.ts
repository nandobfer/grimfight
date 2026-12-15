import { describe, expect, it, vi } from "vitest"
import { readFileSync } from "node:fs"
import { CharacterCountColors, CharacterCountLabel, CharacterCountRefresh, characterCountView } from "../../src/game/ui/characterCountView"

const colors: CharacterCountColors = { available: "available", full: "full" }
const read = (path: string) => readFileSync(path, "utf8")

function makeText() {
    return { setText: vi.fn(), setColor: vi.fn(), setVisible: vi.fn() }
}

describe("characterCountView", () => {
    it("shows the room left during the preparation", () => {
        expect(characterCountView({ current: 2, max: 4, state: "idle", overlayVisible: false }, colors)).toEqual({ visible: true, text: "2 / 4", color: "available" })
    })

    it("hides a full board unless a drag shows the overlay", () => {
        expect(characterCountView({ current: 4, max: 4, state: "idle", overlayVisible: false }, colors).visible).toBe(false)
        expect(characterCountView({ current: 4, max: 4, state: "idle", overlayVisible: true }, colors)).toEqual({ visible: true, text: "4 / 4", color: "full" })
    })

    it("is hidden during combat", () => {
        expect(characterCountView({ current: 1, max: 4, state: "fighting", overlayVisible: false }, colors).visible).toBe(false)
    })
})

describe("CharacterCountLabel", () => {
    it("does not touch the text when nothing changed (no texture rebuild per frame)", () => {
        const text = makeText()
        const label = new CharacterCountLabel(text)
        const view = characterCountView({ current: 1, max: 3, state: "idle", overlayVisible: false }, colors)

        for (let frame = 0; frame < 144; frame++) label.apply(view)

        expect(text.setText).toHaveBeenCalledTimes(1)
        expect(text.setColor).toHaveBeenCalledTimes(1)
        expect(text.setVisible).toHaveBeenCalledTimes(1)
    })

    it("updates only the field that changed, immediately", () => {
        const text = makeText()
        const label = new CharacterCountLabel(text)
        label.apply(characterCountView({ current: 1, max: 3, state: "idle", overlayVisible: false }, colors))

        // Buy: count changes, colour stays.
        label.apply(characterCountView({ current: 2, max: 3, state: "idle", overlayVisible: false }, colors))
        expect(text.setText).toHaveBeenLastCalledWith("2 / 3")
        expect(text.setColor).toHaveBeenCalledTimes(1)

        // Full board while dragging: colour changes.
        label.apply(characterCountView({ current: 3, max: 3, state: "idle", overlayVisible: true }, colors))
        expect(text.setColor).toHaveBeenLastCalledWith("full")

        // Combat: hidden.
        label.apply(characterCountView({ current: 3, max: 3, state: "fighting", overlayVisible: false }, colors))
        expect(text.setVisible).toHaveBeenLastCalledWith(false)
    })

    it("hides without rebuilding and shows again with the current values", () => {
        const text = makeText()
        const label = new CharacterCountLabel(text)
        const view = characterCountView({ current: 1, max: 3, state: "idle", overlayVisible: false }, colors)
        label.apply(view)
        label.hide()
        label.hide()
        expect(text.setVisible).toHaveBeenCalledTimes(2)

        label.apply(view)
        expect(text.setVisible).toHaveBeenLastCalledWith(true)
        expect(text.setText).toHaveBeenCalledTimes(1)
        expect(text.setColor).toHaveBeenCalledTimes(1)
    })
})

describe("board counter invalidation (source contracts; the classes load Phaser)", () => {
    const game = read("src/game/scenes/Game.ts")
    const slice = (from: string, to: string) => game.slice(game.indexOf(from), game.indexOf(to, game.indexOf(from)))

    it("the scene update only refreshes the counter through the dirty flag", () => {
        const update = slice("    update(_time: number, delta: number): void {", "\n    }\n")
        expect(update).toContain("this.flushCharacterCount()")
        expect(update).not.toContain("updateCharacterCount")
        // Behaviour through the real scene methods is covered in CharacterCountFlows.test.ts.
    })

    it("CharacterCountRefresh starts stale and applies once per change", () => {
        const refresh = new CharacterCountRefresh()
        const apply = vi.fn()
        expect(refresh.flush(apply)).toBe(true)
        expect(refresh.flush(apply)).toBe(false)
        refresh.invalidate()
        refresh.invalidate()
        expect(refresh.flush(apply)).toBe(true)
        expect(refresh.flush(apply)).toBe(false)
        expect(apply).toHaveBeenCalledTimes(2)
    })

    it("every scene entry point that changes the board invalidates the counter", () => {
        expect(slice("    changeState(state: GameState) {", "    invalidateCharacterCount() {")).toContain("this.invalidateCharacterCount()")
        expect(slice("    generateFirstCharacter() {", "\n    }\n")).toContain("this.invalidateCharacterCount()")
        expect(slice("this.onUiDragEnd = ", 'EventBus.on("ui-drag-end"')).toContain('if (outcome === "entered") this.invalidateCharacterCount()')
        expect(slice("this.onBenchDrop = ", 'EventBus.on("bench-drop"')).toContain("this.invalidateCharacterCount()")
        expect(slice("    private resetRuntimeRunState() {", "\n    }\n")).toContain("this.characterCountRefresh = new CharacterCountRefresh()")
        // No direct per-call redraw is left outside the flush and the grid itself.
        expect(game.match(/updateCharacterCount\(\)/g)).toHaveLength(1)
    })

    it("every board membership change in the player team invalidates the counter", () => {
        const team = read("src/game/creature/character/PlayerTeam.ts")
        const body = (signature: string) => team.slice(team.indexOf(signature), team.indexOf("\n    }\n", team.indexOf(signature)))
        for (const signature of ["    add(child: Character", "    override remove(", "    override clear(", "    reset() {", "    private storeInBench("]) {
            expect(body(signature), signature).toContain("this.boardChanged()")
        }
        expect(body("    boardChanged() {")).toContain("invalidateCharacterCount")
    })

    it("levelling up and the drop overlay invalidate the counter", () => {
        const character = read("src/game/creature/character/Character.ts")
        const levelUp = character.slice(character.indexOf("    levelUp() {"), character.indexOf("    levelUpTo("))
        expect(levelUp).toContain("this.scene?.invalidateCharacterCount()")

        const grid = read("src/game/tools/Grid.ts")
        const hide = grid.slice(grid.indexOf("    hideDropOverlay() {"), grid.indexOf("    showDropOverlay() {"))
        expect(hide).toContain("this.scene.invalidateCharacterCount()")
        expect(grid.slice(grid.indexOf("    updateCharacterCount() {"), grid.indexOf("    hideCharacterCount() {"))).toContain("this.characterCountLabel.apply(")
    })
})
