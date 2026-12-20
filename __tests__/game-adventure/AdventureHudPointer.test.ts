import { expect, it, vi } from "vitest"
import { AdventureHudPointer } from "../../src/game/ui/Adventure/AdventureHudPointer"
import { AdventureTouchInput } from "../../src/game/systems/Adventure/AdventureTouchInput"
import type { AdventureInput } from "../../src/game/systems/Adventure/AdventureInput"

it("owns three simultaneous inputs, suppresses compatibility clicks and releases the entire gesture on interruption", () => {
    const captured = new Set<number>()
    const canvas = Object.assign(new EventTarget(), {
        style: { touchAction: "auto" },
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
    const target = { id: 1, label: "Abrir", bounds: { x: 0, y: 0, width: 4, height: 4 }, activate: vi.fn(), available: () => true },
        aim = vi.fn(),
        click = vi.fn()
    let current = target
    const hud = new AdventureHudPointer(
        scene,
        { touch, stick, tap, cancelTap: vi.fn(), worldPoint: () => ({ x: 1, y: 1 }), targetAt: () => current } as unknown as AdventureInput,
        (x, y, free) =>
            x >= 220 && x < 280
                ? { name: "interact", target: current, x: 220, y: 0, width: 60, height: 100, tap }
                : free
                  ? { x: x - 50, y: y - 50, width: 100, height: 100, name: x < 200 ? "move" : "aim" }
                  : undefined,
        vi.fn(),
        aim,
    )
    canvas.addEventListener("click", click)
    const send = (type: string, pointerId: number, x = 180, timeStamp = 1) =>
        canvas.dispatchEvent(
            Object.assign(Object.defineProperty(new Event(type, { cancelable: true }), "timeStamp", { value: timeStamp }), {
                isPrimary: pointerId === 1,
                pointerId,
                clientX: x + 10,
                clientY: 35,
                button: 0,
                pointerType: "touch",
            }),
        )
    try {
        for (const event of ["pointercancel", "lostpointercapture", "blur", "orientationchange", "resize", "visibilitychange"]) {
            aim.mockClear()
            expect(send("pointerdown", 1, 45)).toBe(false)
            send("pointerdown", 2, 170)
            expect(touch.vector("move")).toEqual({ x: 0, y: 0 })
            send("pointermove", 1, 160)
            send("pointermove", 2, 35)
            send("pointerdown", 8, 180)
            send("pointerdown", 3, 125)
            expect(captured.size).toBe(3)
            expect(aim.mock.calls).toEqual([[340, 50]])
            expect(tap).not.toHaveBeenCalled()
            send("pointerup", 9)
            send("pointermove", 9)
            expect(touch.vector("aim")?.x).toBe(-1)
            send("pointerup", 3, 125)
            expect(tap).toHaveBeenCalledOnce()
            tap.mockClear()
            expect(send("click", 3)).toBe(false)
            expect(click).not.toHaveBeenCalled()
            expect(touch.vector("move")?.x).toBe(1)
            send("pointerup", 1)
            expect(touch.vector("aim")?.x).toBe(-1)
            send("pointerdown", 4, 45)
            if (event === "visibilitychange") document.dispatchEvent(new Event(event))
            else if (event === "blur") canvas.dispatchEvent(new Event(event))
            else send(event, 2)
            expect(captured.size).toBe(0)
            expect(touch.vector("aim")).toBeUndefined()
            expect(touch.vector("move")).toBeUndefined()
        }
        for (const x of [45, 125]) {
            send("pointerdown", 1, x)
            send("pointermove", 1, 180)
            send("pointerup", 1, x)
            send("pointerdown", 1, x)
            current = { ...target, id: 2 }
            send("pointerup", 1, x)
            current = target
        }
        send("pointerdown", 1, 45)
        send("pointerup", 1, 45, 900)
        expect(tap).not.toHaveBeenCalled()
        send("pointerdown", 1, 45)
        send("pointerup", 1, 45)
        expect(tap).toHaveBeenCalledExactlyOnceWith(target, { x: 1, y: 1 })
    } finally {
        hud.dispose()
        vi.unstubAllGlobals()
    }
    expect(send("pointerdown", 1, 45)).toBe(true)
})
