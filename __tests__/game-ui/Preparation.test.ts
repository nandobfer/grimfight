import { afterEach, describe, expect, it, vi } from "vitest"
import { preparationLayout } from "../../src/game/systems/Arena/ArenaPreparationLayout"
import { ArenaGeometry } from "../../src/game/systems/Arena/ArenaGeometry"
import { arenas } from "../../src/game/systems/Arena/ArenaPresets"
import { LONG_PRESS_MS, PreparationDragController } from "../../src/game/ui/Preparation/PreparationDragController"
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

describe.each(arenas)("courtyard: $name", (preset) => {
    it.each([
        [1280, 720],
        [1920, 1080],
        [390, 844],
        [360, 800],
        [412, 915],
        [360, 670],
        [620, 360],
        [640, 140],
        [640, 180],
        [640, 240],
        [640, 320],
        [640, 200],
        [640, 360],
        [700, 360],
        [800, 360],
        [844, 390],
    ])("keeps entrances, controls and groups reachable at %i x %i", (w, h) => {
        const arena = new ArenaGeometry(preset)
        const { offers, details, guests, signs, fight, reroll, origin, zoom, shop, tavern } = preparationLayout(w, h, arena)
        const g = arena.gridBounds
        const rects = [
            ...offers,
            ...details,
            ...guests,
            ...signs,
            fight,
            reroll,
            ...[shop, tavern].map(({ x, y }) => ({ x: x - 48 * zoom, y: y - 48 * zoom, w: 96 * zoom, h: 96 * zoom })),
            { x: (g.left - origin.x) * zoom, y: (g.top - origin.y) * zoom, w: (g.right - g.left) * zoom, h: (g.bottom - g.top) * zoom },
        ]
        expect(offers).toHaveLength(5)
        const { yard, side, market, reserve, bottom, floorTop, wing } = preparationLayout(w, h, arena)
        const original = side ? (h < 500 ? 48 : 86) : Math.min(392, Math.max(268, h * 0.435))
        expect(yard).toBe(original/2 + (side ? 0 : 2 * details[0].h))
        const pitch = Math.floor(110 * Math.min(1.18, ...(side ? [wing / 284, h / 525] : [w / 432, original / 390])))
        const low = side && h < 360
        expect(details).toHaveLength(offers.length)
        if (w === 640 && h === 200) {
            expect(guests).toHaveLength(6)
            expect(guests[4].y).toBeGreaterThan(guests[0].y)
        }
        for (const [i,r] of details.entries()) {
            expect(r.y).toBeGreaterThanOrEqual(floorTop - 0.001)
            expect(r.x+r.w).toBeCloseTo(offers[i].x+offers[i].w)
            expect(r.y+r.h).toBeCloseTo(offers[i].y)
            expect(r.y+r.h).toBeLessThanOrEqual(bottom+yard)
        }
        if (low) expect(fight.w).toBeGreaterThanOrEqual(32)
        for (const [places, region, columns] of [
            [offers, market, side ? 3 : 2],
            [guests, reserve, side ? 3 : 2],
        ] as const) {
            for (const r of places) {
                if (low) {
                    expect(r.size).toBeGreaterThanOrEqual(32)
                    expect(r.h).toBeGreaterThanOrEqual(44)
                } else expect(r.size * 2).toBeCloseTo(Math.min(((region.w + 1) / columns - 1) * 1.08, (pitch - 34) * 1.24))
                expect(r.foot).toBeGreaterThan(r.y)
                expect(r.foot + 18).toBeLessThan(r.y + r.h)
                expect(r.x + r.w).toBeLessThanOrEqual(region.x + region.w + 0.001)
            }
        }
        for (const r of rects) {
            expect(r.w).toBeGreaterThan(0)
            expect(r.h).toBeGreaterThan(0)
            expect(r.x).toBeGreaterThanOrEqual(0)
            expect(r.y).toBeGreaterThanOrEqual(0)
            expect(r.x + r.w).toBeLessThanOrEqual(w)
            expect(r.y + r.h).toBeLessThanOrEqual(h)
            expect(rects.filter((o) => o.x < r.x + r.w && o.x + o.w > r.x && o.y < r.y + r.h && o.y + o.h > r.y)).toEqual([r])
        }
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
    const targetAt = vi.fn((x: number): string | undefined => (blocked() ? "block" : x > 50 ? "store" : undefined))
    const hud = { layout: { guests: [{ size: 32 }] }, root: { add: vi.fn() }, indicate: vi.fn(), hover: vi.fn(), targetAt, returnFigure: vi.fn(), showReserveHint: vi.fn() }
    const controller = new PreparationDragController(scene as never, hud as never)
    let now = 0
    function event(type: string, x = 180) {
        const e = Object.assign(new Event(type), { pointerId: 1, clientX: x, clientY: 20, button: 0, pointerType: "touch" })
        return Object.defineProperty(e, "timeStamp", { value: now })
    }
    const press = () =>
        controller.start(
            event("pointerdown", 20) as unknown as PointerEvent,
            { rect: { x: 0, y: 0, w: 25, h: 25 }, source: "bench", dto: dto as never, tap },
            target as never,
        )
    const send = (type: string, x?: number) => (type === "visibilitychange" ? doc : win).dispatchEvent(event(type, x))
    press()
    const advance = (ms: number) => {
        now += ms
    }
    return { controller, press, send, settle, tap, scene, blocked, hud, advance }
}
describe("real pointer release handlers", () => {
    it.each(["pointerup", "pointercancel"])("clears Silvano's bench space warning on %s", (end) => {
        const { scene, send, hud, settle } = setup()
        scene.playerTeam.bench.getCharacter().name = "silvano"
        Object.assign(scene.grid, { geometry: () => ({ left: 0, top: 0, cellW: 20, cellH: 20, cols: 5, rows: 5, allowedRowStart: 0 }) })
        scene.grid.planCharacterDrop.mockReturnValue({ plan: { kind: "reject" } })
        send("pointermove", 60)
        expect(hud.showReserveHint).toHaveBeenLastCalledWith(expect.anything(), expect.stringContaining("3 casas"))
        send(end, 60)
        expect(hud.showReserveHint).toHaveBeenLastCalledWith()
        expect(hud.returnFigure).toHaveBeenCalledOnce()
        expect(settle).not.toHaveBeenCalled()
    })
    it('only accepts a short release on the same current store action and uncovered canvas', () => {
        const { controller, scene, hud, send, advance } = setup()
        controller.cancel()
        const dto = {id:'offer'}
        let current = true
        const store = {currentOffer: () => current ? {character:dto} : undefined}
        Object.assign(scene.playerTeam,{store})
        const tap = vi.fn()
        const zone = {source:'store' as const, dto:dto as never, offerIndex:0, tap, tapOnly:false}
        const hit = vi.fn(()=>zone)
        Object.assign(hud,{hit})
        const over = vi.fn(()=>scene.game.canvas)
        Object.assign(document,{elementFromPoint:over})
        const start = (tapOnly=false) => controller.start({button:0, pointerId:1, clientX:20, clientY:20,timeStamp:0} as PointerEvent,
            {...zone,tapOnly},scene.game.canvas as never)
        start(); send('pointerup',20)
        start(true); send('pointerup',20)
        hit.mockReturnValueOnce({...zone,tapOnly:true})
        start(); send('pointerup',20)
        start(true); send('pointermove',80); send('pointerup',20)
        start(); over.mockReturnValueOnce(new EventTarget()); send('pointerup',20)
        start(); current=false; send('pointerup',20)
        current=true
        start(); advance(LONG_PRESS_MS); send('pointerup',20)
        expect(tap).toHaveBeenCalledTimes(1)
        expect(scene.grid.showDropOverlay).not.toHaveBeenCalled()
        controller.dispose()
    })
    it("previews the reserve, clears the cell and revalidates the requested cell on release", () => {
        const { controller, scene, hud, send } = setup()
        controller.cancel()
        const dto = { id: "offer", name: "clover" }
        const buy = vi.fn(() => true)
        const plan = vi.fn(() => ({ destination: { kind: "bench" } }))
        Object.assign(scene.playerTeam, { store: { currentOffer: () => ({ character: dto }), plan, buy } })
        Object.assign(scene.grid, { geometry: () => ({ left: 0, top: 0, cellW: 20, cellH: 20, cols: 5, rows: 5, allowedRowStart: 0 }) })
        Object.assign(scene.tavern, { renderStoreLabel: vi.fn() })
        const hint = vi.fn()
        Object.assign(hud, { showReserveHint: hint })
        const pressOffer = () => controller.start(
            { button: 0, pointerId: 1, clientX: 180, clientY: 20 } as PointerEvent,
            { source: "store", dto: dto as never, tap: vi.fn() },
            scene.game.canvas as never,
        )
        pressOffer()
        send("pointermove", 60)
        expect(hint).toHaveBeenLastCalledWith(expect.anything())
        expect(hud.indicate).toHaveBeenLastCalledWith("store", "bench")
        expect(scene.grid.hideHighlight).toHaveBeenCalled()
        send("pointermove", 180)
        expect(hint).toHaveBeenLastCalledWith(undefined)
        send("pointermove", 60)
        expect(hint).toHaveBeenLastCalledWith(expect.anything())
        send("pointercancel", 60)
        expect(hint).toHaveBeenLastCalledWith()
        pressOffer()
        send("pointermove", 60)
        hud.targetAt.mockReturnValueOnce("block")
        send("pointerup", 60)
        expect(buy).not.toHaveBeenCalled()
        pressOffer()
        send("pointermove", 60)
        send("pointerup", 60)
        expect(buy).toHaveBeenCalledExactlyOnceWith(dto.id, { kind: "board", cell: { col: 1, row: 0 } })
        expect(hint).toHaveBeenLastCalledWith()
        controller.dispose()
    })
    it("refuses a drop on an overlay even when the pointer remains captured by the canvas", () => {
        const { controller, send, hud, settle } = setup()
        const overlay = vi.fn(() => new EventTarget())
        Object.assign(document, { elementFromPoint: overlay })
        send("pointermove")
        send("pointerup")
        expect(overlay).toHaveBeenCalledWith(180, 20)
        expect(hud.targetAt).not.toHaveBeenCalled()
        expect(settle).not.toHaveBeenCalled()
        controller.dispose()
    })
    it("accepts an open commercial floor, refuses an interactive fixture at the same point", () => {
        const { controller, press, send, hud, settle } = setup()
        hud.targetAt.mockReturnValue("block")
        send("pointermove", 90)
        send("pointerup", 90)
        expect(settle).not.toHaveBeenCalled()
        hud.targetAt.mockReturnValue("store")
        press()
        send("pointermove", 90)
        send("pointerup", 90)
        expect(settle).toHaveBeenCalledExactlyOnceWith("C", expect.anything())
        controller.dispose()
    })
    it("only taps before the long press threshold and still allows a delayed drag", () => {
        const { controller, press, send, settle, tap, advance } = setup()
        advance(LONG_PRESS_MS - 1)
        send("pointerup", 20)
        expect(tap).toHaveBeenCalledOnce()
        press()
        advance(LONG_PRESS_MS)
        send("pointerup", 20)
        expect(tap).toHaveBeenCalledOnce()
        expect(settle).not.toHaveBeenCalled()
        press()
        advance(LONG_PRESS_MS + 1)
        send("pointermove")
        send("pointerup")
        expect(settle).toHaveBeenCalledOnce()
        controller.dispose()
    })
    it.each([...CANCEL_EVENT_TYPES].filter((t) => t !== "mousecancel"))("cancels %s over a merchant before the next destination lookup", (type) => {
        const { controller, send, settle, hud } = setup()
        send("pointermove")
        hud.targetAt.mockClear()
        send(type)
        send("pointerup")
        expect(hud.targetAt).not.toHaveBeenCalled()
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
import { clientToCanvas } from '../../src/game/systems/Arena/ArenaProjection'

it('projects touches from the live inset canvas at both edges after resize',()=>{
    const rect = {left:32,top:15,width:320,height:180}
    expect(clientToCanvas({clientX:32,clientY:15},rect,640,360)).toEqual({x:0,y:0})
    expect(clientToCanvas({clientX:351,clientY:194},rect,640,360)).toEqual({x:638,y:358})
    expect(clientToCanvas({clientX:351,clientY:194},{...rect,width:640,height:360},640,360)).toEqual({x:319,y:179})
})
