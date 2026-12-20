import { expect, it, vi } from "vitest"
import { AdventureHudPointer } from "../../src/game/ui/Adventure/AdventureHudPointer"
import { AdventureTouchInput } from "../../src/game/systems/Adventure/AdventureTouchInput"
import type { AdventureInput } from "../../src/game/systems/Adventure/AdventureInput"

it("owns three simultaneous inputs, suppresses compatibility clicks and releases the entire gesture on interruption", () => {
    const captured = new Set<number>()
    const canvas = Object.assign(new EventTarget(), {
        getBoundingClientRect: () => ({ left: 10, top: 10, width: 200, height: 50 }),
        setPointerCapture: (id: number) => captured.add(id),
        hasPointerCapture: (id: number) => captured.has(id),
        releasePointerCapture: (id: number) => captured.delete(id),
    })
    vi.stubGlobal("window", canvas)
    vi.stubGlobal("document", new EventTarget())
    const touch = new AdventureTouchInput(),
        tap = vi.fn(),
        stick = vi.fn()
    const scene = { game: { canvas }, scale: { width: 400, height: 100 } } as unknown as Phaser.Scene
    const hud = new AdventureHudPointer(
        scene,
        { touch, stick } as unknown as AdventureInput,
        (x) =>
            x >= 300
                ? undefined
                : {
                      x: Math.floor(x / 100) * 100,
                      y: 0,
                      width: 100,
                      height: 100,
                      name: x < 100 ? "move" : x < 200 ? "aim" : "interact",
                      tap,
                  },
        vi.fn(),
    )
    const send = (type: string, pointerId: number, x = 180) =>
        canvas.dispatchEvent(
            Object.assign(new Event(type, { cancelable: true }), {
                pointerId,
                clientX: x + 10,
                clientY: 35,
                button: 0,
                pointerType: "touch",
            }),
        )
    try {
        for (const event of ["pointercancel", "lostpointercapture", "blur", "orientationchange", "resize"]) {
            expect(send("pointerdown", 1, 45)).toBe(false)
            send("pointerdown", 2, 55)
            send("pointerdown", 3, 125)
            expect(captured.size).toBe(3)
            expect(tap).toHaveBeenCalledOnce()
            tap.mockClear()
            send("pointerup", 9)
            send("pointermove", 9)
            expect(touch.vector("aim")?.x).toBe(-1)
            send("pointerup", 3)
            expect(send("click", 3)).toBe(false)
            expect(touch.vector("move")?.x).toBe(1)
            send("pointerup", 1)
            expect(touch.vector("aim")?.x).toBe(-1)
            send("pointerdown", 4, 45)
            send(event, 2)
            expect(captured.size).toBe(0)
            expect(touch.vector("aim")).toBeUndefined()
            expect(touch.vector("move")).toBeUndefined()
        }
    } finally {
        hud.dispose()
        vi.unstubAllGlobals()
    }
    expect(send("pointerdown", 1, 45)).toBe(true)
})
