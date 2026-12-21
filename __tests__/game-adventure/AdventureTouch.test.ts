import { expect, it, vi } from "vitest"
import { AdventureTouchInput } from "../../src/game/systems/Adventure/AdventureTouchInput"
import { AdventureInput } from "../../src/game/systems/Adventure/AdventureInput"
import { AdventureEncounter } from "../../src/game/systems/Adventure/AdventureEncounter"

function target() {
    return {
        setPointerCapture: vi.fn(),
        releasePointerCapture: vi.fn(),
        hasPointerCapture: () => true,
        style: { setProperty: vi.fn(), removeProperty: vi.fn() },
        getBoundingClientRect: () => ({ left: 40, top: 120, width: 100, height: 100 }),
    } as unknown as HTMLElement
}
it("reserves independent pointers, rejects cross gestures and clears capture", () => {
    const input = new AdventureTouchInput(),
        left = target(),
        right = target()
    expect(input.start("move", 4, left)).toBe(true)
    expect(input.start("aim", 4, right)).toBe(false)
    expect(input.start("move", 5, left)).toBe(false)
    input.start("aim", 5, right)
    input.update("move", 4, 140, 120)
    input.update("aim", 5, 40, 170)
    input.update("move", 5, 90, 170)
    input.end("move", 5)
    expect(input.vector("move")?.x).toBeCloseTo(Math.SQRT1_2)
    expect(input.vector("move")?.y).toBeCloseTo(-Math.SQRT1_2)
    expect(input.vector("aim")).toEqual({ x: -1, y: 0 })
    input.end("move", 4)
    expect(input.vector("move")).toBeUndefined()
    expect(input.vector("aim")).toBeDefined()
    input.update("aim", 5, 91, 171)
    expect(input.vector("aim")).toEqual({ x: 0, y: 0 })
    input.clear()
    expect(right.releasePointerCapture).toHaveBeenCalledWith(5)
    expect(input.vector("aim")).toBeUndefined()
})

it("samples two sticks and one action, reprojects a stationary mouse and cancels on resize and blur", () => {
    const w = new EventTarget(),
        doc = new EventTarget()
    vi.stubGlobal("window", w)
    vi.stubGlobal("document", doc)
    const canvas = Object.assign(new EventTarget(), { getBoundingClientRect: () => ({ x: 20, y: 10, width: 200, height: 150 }) })
    const encounter = new AdventureEncounter("a", "host")
    const input = new AdventureInput(canvas as HTMLCanvasElement, encounter, vi.fn(), vi.fn(), vi.fn())
    const sample = (x = 0) => input.sample({ x: 0, y: 0 }, { x, y: 0, width: 400, height: 300 })
    try {
        canvas.dispatchEvent(Object.assign(new Event("pointermove"), { pointerType: "mouse", clientX: 70, clientY: 60 }))
        sample()
        expect(input.cursor).toEqual({ x: 100, y: 100 })
        sample(200)
        expect(input.cursor).toEqual({ x: 300, y: 100 })
        input.touch.start("move", 1, target())
        input.touch.start("aim", 2, target())
        input.stick("aim")
        input.touch.update("move", 1, 140, 170)
        input.touch.update("aim", 2, 90, 120)
        input.interact()
        sample()
        expect(encounter.command).toMatchObject({ moveX: 1, aimY: -1, interaction: "key" })
        sample()
        expect(encounter.command?.interaction).toBeUndefined()
        const targetItem = {
            id: 3,
            label: "Coletar",
            available: () => true,
            activate: vi.fn(),
            bounds: { x: 0, y: 0, width: 2, height: 2 },
        }
        input.tap(targetItem)
        sample()
        expect(input.expected).toBe(targetItem)
        expect(encounter.command?.interaction).toBe("key")
        sample()
        expect(input.expected).toBeUndefined()
        expect(encounter.command?.interaction).toBeUndefined()
        for (const event of ["resize", "blur", "orientationchange"]) {
            w.dispatchEvent(new Event(event))
            sample()
            expect(encounter.command).toMatchObject({ moveX: 0, moveY: 0, aimX: 0, aimY: 0 })
            input.touch.start("move", 1, target())
            input.touch.update("move", 1, 140, 170)
        }
    } finally {
        input.dispose()
        vi.unstubAllGlobals()
    }
})

it("tags the aim with the device that produced it and lets hybrid devices switch", () => {
    const w = new EventTarget(),
        doc = new EventTarget()
    vi.stubGlobal("window", w)
    vi.stubGlobal("document", doc)
    const canvas = Object.assign(new EventTarget(), { getBoundingClientRect: () => ({ x: 20, y: 10, width: 200, height: 150 }) })
    const encounter = new AdventureEncounter("a", "host")
    const input = new AdventureInput(canvas as HTMLCanvasElement, encounter, vi.fn(), vi.fn(), vi.fn())
    const sample = () => input.sample({ x: 0, y: 0 }, { x: 0, y: 0, width: 400, height: 300 })
    const mouse = (clientX: number) =>
        canvas.dispatchEvent(Object.assign(new Event("pointermove"), { pointerType: "mouse", clientX, clientY: 60 }))
    try {
        mouse(70)
        sample()
        expect(encounter.command).toMatchObject({ aimSource: "mouse" })
        expect(encounter.command!.aimX).toBeGreaterThan(0)
        sample()
        expect(encounter.command).toMatchObject({ aimSource: "mouse" })
        canvas.dispatchEvent(new Event("pointerleave"))
        sample()
        expect(encounter.command).toMatchObject({ aimX: 0, aimY: 0 })
        input.touch.start("move", 1, target())
        input.touch.update("move", 1, 140, 170)
        sample()
        expect(encounter.command).toMatchObject({ moveX: 1, aimX: 0, aimY: 0 })
        input.touch.start("aim", 2, target())
        input.stick("aim")
        sample()
        expect(encounter.command).toMatchObject({ aimX: 0, aimY: 0, aimSource: "touch" })
        input.touch.update("aim", 2, 40, 170)
        mouse(200)
        sample()
        expect(encounter.command).toMatchObject({ aimX: -1, aimY: 0, aimSource: "touch" })
        input.touch.end("aim", 2)
        sample()
        expect(encounter.command).toMatchObject({ aimX: 0, aimY: 0 })
        mouse(70)
        sample()
        expect(encounter.command).toMatchObject({ aimSource: "mouse" })
    } finally {
        input.dispose()
        vi.unstubAllGlobals()
    }
})
