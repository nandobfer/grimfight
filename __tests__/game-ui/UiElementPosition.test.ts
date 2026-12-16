import { describe, expect, it, vi } from "vitest"

// UiElement only needs Phaser for an instanceof check; the creature is a plain target here.
vi.mock("phaser", () => ({ default: { GameObjects: { Text: class {} } } }))
vi.mock("../../src/game/creature/Creature", () => ({ Creature: class {} }))

const { UiElement } = await import("../../src/game/ui/UiElement")

function makeChild() {
    return { setPosition: vi.fn(), setVisible: vi.fn(), setAlpha: vi.fn(), setDepth: vi.fn(), destroy: vi.fn() }
}

function makeElement(offsetX = 3, offsetY = -7) {
    const target = { x: 100, y: 200, scene: {} }
    const children = [makeChild(), makeChild()]
    const element = new UiElement(target as never, { offsetX, offsetY }, children as never)
    return { target, children, element }
}

describe("UiElement position cache", () => {
    it("places the children once at creation", () => {
        const { children } = makeElement(3, -7)
        for (const child of children) {
            expect(child.setPosition).toHaveBeenCalledTimes(1)
            expect(child.setPosition).toHaveBeenLastCalledWith(103, 193)
        }
    })

    it("does not touch the children while the target stands still", () => {
        const { children, element } = makeElement()
        for (let frame = 0; frame < 144; frame++) element.updatePosition()
        for (const child of children) expect(child.setPosition).toHaveBeenCalledTimes(1)
    })

    it("follows the target as soon as it moves (drag, combat movement)", () => {
        const { target, children, element } = makeElement(3, -7)
        target.x = 150
        element.updatePosition()
        element.updatePosition()
        for (const child of children) {
            expect(child.setPosition).toHaveBeenCalledTimes(2)
            expect(child.setPosition).toHaveBeenLastCalledWith(153, 193)
        }
    })

    it("re-applies once after invalidatePosition, setOffset or reset", () => {
        const { children, element } = makeElement()

        element.invalidatePosition()
        element.updatePosition()
        element.updatePosition()
        expect(children[0].setPosition).toHaveBeenCalledTimes(2)

        element.setOffset(10, 20)
        element.updatePosition()
        expect(children[0].setPosition).toHaveBeenCalledTimes(3)
        expect(children[0].setPosition).toHaveBeenLastCalledWith(110, 220)

        element.reset()
        element.updatePosition()
        expect(children[0].setPosition).toHaveBeenCalledTimes(4)
    })

    it("ignores an unchanged offset", () => {
        const { children, element } = makeElement(3, -7)
        element.setOffset(3, -7)
        element.updatePosition()
        expect(children[0].setPosition).toHaveBeenCalledTimes(1)
    })

    it("is safe after destroy", () => {
        const { element } = makeElement()
        element.destroy()
        expect(() => element.updatePosition()).not.toThrow()
    })
})

describe("bars and badges keep the cache consistent", async () => {
    const { readFileSync } = await import("node:fs")
    const read = (path: string) => readFileSync(path, "utf8")

    it("ProgressBar changes its offsets through setOffset (the cache is invalidated)", () => {
        const source = read("src/game/ui/ProgressBar.ts")
        expect(source).toContain("this.setOffset(")
        expect(source).not.toMatch(/this\.offset[XY]\s*(-|\+)?=/)
    })

    it("creature and character UI resets invalidate the cached position", () => {
        expect(read("src/game/ui/UiElement.ts")).toMatch(/reset\(\) \{[^}]*this\.invalidatePosition\(\)/)
        expect(read("src/game/creature/character/Character.ts")).toContain("this.levelBadge?.invalidatePosition()")
    })
})
