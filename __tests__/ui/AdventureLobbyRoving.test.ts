import { describe, expect, it } from "vitest"
import { entryIndex, nextIndex, type RovingItem } from "../../src/ui/Adventure/Lobby/rovingFocus"

const items = (...spec: string[]): RovingItem[] => spec.map((s) => ({ selected: s.includes("*"), disabled: s.includes("x") }))

describe("foco itinerante dos grupos do lobby", () => {
    it("(a) sem seleção, o primeiro habilitado é o ponto de entrada", () => {
        expect(entryIndex(items("x", "", ""))).toBe(1)
        expect(entryIndex(items("", "", ""))).toBe(0)
    })
    it("(b) o selecionado habilitado é o ponto de entrada", () => {
        expect(entryIndex(items("", "x", "*"))).toBe(2)
    })
    it("(c) selecionado desabilitado cede a entrada ao primeiro habilitado", () => {
        expect(entryIndex(items("x", "*x", "", ""))).toBe(2)
        expect(entryIndex(items("x", "*x"))).toBe(-1)
    })
    it("(e) setas pulam desabilitados, dão a volta e Home/End vão às pontas", () => {
        const list = items("", "x", "", "", "x")
        expect(nextIndex(list, 0, "ArrowRight")).toBe(2)
        expect(nextIndex(list, 3, "ArrowRight")).toBe(0)
        expect(nextIndex(list, 0, "ArrowLeft")).toBe(3)
        expect(nextIndex(list, 2, "Home")).toBe(0)
        expect(nextIndex(list, 0, "End")).toBe(3)
        expect(nextIndex(list, 2, "Enter")).toBe(2)
    })
    it("em grade, cima e baixo pulam uma linha e param na borda", () => {
        const grid = items("", "", "", "", "x", "", "", "")
        expect(nextIndex(grid, 1, "ArrowDown", 4)).toBe(5)
        expect(nextIndex(grid, 0, "ArrowDown", 4)).toBe(0)
        expect(nextIndex(grid, 5, "ArrowUp", 4)).toBe(1)
        expect(nextIndex(grid, 6, "ArrowDown", 4)).toBe(6)
        expect(nextIndex(grid, 1, "ArrowUp", 4)).toBe(1)
    })
})
