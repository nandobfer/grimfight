import { afterEach, describe, expect, it, vi } from "vitest"
import { inside, preparationLayout } from "../../src/game/ui/Preparation/PreparationLayout"
import { PreparationDragController } from "../../src/game/ui/Preparation/PreparationDragController"
import { CANCEL_EVENT_TYPES, isCancelledDragEvent } from "../../src/game/creature/character/DragEnd"

vi.mock("../../src/game/tools/EventBus", () => ({ EventBus: { emit: vi.fn() } }))
vi.mock("../../src/game/ui/Preparation/PreparationCharacterSprite", () => ({
    PreparationCharacterSprite: class {
        setPosition() {}
        clearTint() {}
        setTint() {}
        destroy() {}
    },
}))

describe("screen space preparation", () => {
    it.each([
        [1280, 720],
        [1920, 1080],
        [390, 844],
        [360, 800],
        [800, 360],
        [844, 390],
    ])("keeps controls and both panels reachable at %i x %i", (w, h) => {
        const { counter, roster, fight, reroll, available } = preparationLayout(w, h, true, true)
        const rects = [counter!, roster!, fight, reroll]
        expect(available).toBeGreaterThan(0)
        for (const r of rects) {
            expect(r.x).toBeGreaterThanOrEqual(0)
            expect(r.y).toBeGreaterThanOrEqual(0)
            expect(r.x + r.w).toBeLessThanOrEqual(w)
            expect(r.y + r.h).toBeLessThanOrEqual(h)
            expect(rects.filter((other) => inside(other, r.x + r.w / 2, r.y + r.h / 2))).toEqual([r])
        }
        expect(preparationLayout(w, h, false, false).counter).toBeUndefined()
        expect(preparationLayout(w, h, true, true, false).available).toBe(h)
    })
})

afterEach(() => vi.unstubAllGlobals())
function setup() {
    const win = new EventTarget(),
        canvas = new EventTarget(),
        doc = new EventTarget()
    vi.stubGlobal("window", win)
    vi.stubGlobal("document", doc)
    const target = Object.assign(canvas, {
        getBoundingClientRect: () => ({ left: 10, top: 10, width: 200, height: 200 }),
        setPointerCapture: vi.fn(),
        releasePointerCapture: vi.fn(),
        hasPointerCapture: () => true,
    })
    const dto = { id: "C", name: "clover", level: 2 },
        settle = vi.fn(() => "sold"),
        tap = vi.fn(),
        blocked = vi.fn(() => false)
    const scene = {
        game: { canvas },
        scale: { width: 100, height: 100 },
        canPrepare: vi.fn(() => true),
        inventoryBag: { blocksPoint: blocked },
        camera: { width: 100, height: 100, getWorldPoint: (x: number, y: number) => ({ x, y }) },
        playerTeam: { bench: { getCharacter: vi.fn(() => dto) }, settleBenchGhost: settle },
        grid: { showDropOverlay: vi.fn(), hideDropOverlay: vi.fn(), hideHighlight: vi.fn(), planCharacterDrop: vi.fn() },
        shopkeeper: {
            onCharacterDragGlow: vi.fn(),
            renderCharacterCost: vi.fn(),
            hideCharacterCost: vi.fn(),
            getBounds: () => ({ contains: (x: number) => x > 50 }),
        },
        tavern: { getBounds: () => ({ contains: () => false }), onCharacterDragGlow: vi.fn(), hideStoreLabel: vi.fn() },
    }
    const hud = { root: { add: vi.fn() }, hover: vi.fn(), panelAt: vi.fn(), returnFigure: vi.fn() }
    const controller = new PreparationDragController(scene as never, hud as never)
    function event(type: string, x = 180) {
        return Object.assign(new Event(type), { pointerId: 1, clientX: x, clientY: 20, button: 0, pointerType: "touch" })
    }
    const press = () =>
        controller.start(
            event("pointerdown", 20) as unknown as PointerEvent,
            { rect: { x: 0, y: 0, w: 25, h: 25 }, source: "bench", dto: dto as never, tap },
            target as never,
        )
    const send = (type: string, x?: number) => (type === "visibilitychange" ? doc : win).dispatchEvent(event(type, x))
    press()
    return { controller, press, send, settle, tap, scene, blocked, hud }
}
describe("real pointer release handlers", () => {
    it.each([...CANCEL_EVENT_TYPES].filter((t) => t !== "mousecancel"))("cancels %s over a merchant before the next destination lookup", (type) => {
        const { controller, send, settle, hud } = setup()
        send("pointermove")
        hud.panelAt.mockClear()
        send(type)
        send("pointerup")
        expect(hud.panelAt).not.toHaveBeenCalled()
        expect(settle).not.toHaveBeenCalled()
        controller.dispose()
    })
    it("taps to inspect, then releases the selected ID exactly once", () => {
        const { controller, press, send, tap, settle } = setup()
        send("pointermove", 24)
        send("pointerup", 24)
        expect(tap).toHaveBeenCalledOnce()
        expect(settle).not.toHaveBeenCalled()
        press()
        send("pointermove")
        send("pointerup")
        send("pointerup")
        expect(settle).toHaveBeenCalledExactlyOnceWith("C", expect.anything())
        controller.dispose()
    })
    it("guards the backpack, phase, stale copy, outside release and disposal", () => {
        const { controller, press, send, scene, blocked, settle } = setup()
        send("pointermove")
        blocked.mockReturnValue(true)
        send("pointerup")
        blocked.mockReturnValue(false)
        press()
        send("pointermove")
        send("pointerup", 230)
        press()
        send("pointermove")
        scene.canPrepare.mockReturnValue(false)
        controller.validate()
        scene.canPrepare.mockReturnValue(true)
        send("pointerup")
        press()
        send("pointermove")
        scene.playerTeam.bench.getCharacter.mockReturnValueOnce(undefined as never)
        controller.validate()
        send("pointerup")
        press()
        send("pointermove")
        controller.dispose()
        send("pointerup")
        expect(settle).not.toHaveBeenCalled()
        expect(isCancelledDragEvent({ type: "unknown" })).toBe(true)
    })
})
