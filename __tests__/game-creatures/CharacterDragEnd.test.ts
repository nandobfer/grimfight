import { describe, expect, it, vi } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { hydrateOrDiscard } from "../../src/game/creature/character/CharacterHydration"
import { benchBridgeEvent, isCancelEventType, isCancelledDragEvent } from "../../src/game/creature/character/DragEnd"

describe("hydrateOrDiscard", () => {
    it("discards a unit whose loading fails after it was created, then rethrows", () => {
        const failure = new Error("item class not found")
        const character = {
            loadFromDto: vi.fn(() => {
                throw failure
            }),
            discard: vi.fn(),
        }

        expect(() => hydrateOrDiscard(character, { id: "a" })).toThrow(failure)
        expect(character.discard).toHaveBeenCalledOnce()
    })

    it("returns the loaded unit untouched on success", () => {
        const character = { loadFromDto: vi.fn(), discard: vi.fn() }

        expect(hydrateOrDiscard(character, { id: "a" })).toBe(character)
        expect(character.loadFromDto).toHaveBeenCalledWith({ id: "a" })
        expect(character.discard).not.toHaveBeenCalled()
    })
})

describe("drag end outcome", () => {
    it("treats cancel, blur and hidden-tab endings as cancelled, releases as real drops", () => {
        for (const type of ["pointercancel", "touchcancel", "blur", "visibilitychange"]) {
            expect(isCancelledDragEvent({ type })).toBe(true)
            expect(isCancelEventType(type)).toBe(true)
        }
        for (const type of ["pointerup", "mouseup", "touchend"]) {
            expect(isCancelledDragEvent({ type })).toBe(false)
            expect(isCancelEventType(type)).toBe(false)
        }
        expect(isCancelledDragEvent(undefined)).toBe(true)
        expect(isCancelEventType(undefined)).toBe(false)
    })

    it("finishes a cancelled drag on the global event, without waiting for a Phaser dragend", () => {
        // Character loads Phaser, so this contract is checked on the source (repo convention).
        const source = readFileSync(join(process.cwd(), "src/game/creature/character/Character.ts"), "utf8")
        const finish = source.slice(source.indexOf("const finish = "), source.indexOf("window.addEventListener(\"pointermove\""))
        const host = source.slice(source.indexOf("new DragSession({"), source.indexOf("merging = false"))

        // The global cancel ends the session itself (behavior covered in DragSession.test.ts).
        expect(finish).toContain("if (cancelled) this.dragSession.cancel({ notify: false })")
        expect(host).toContain("clearFeedback: () => this.finishDragVisuals()")
        expect(host).toContain("this.setVisible(true)")
        expect(host).toContain("this.body.enable = true")
        expect(host).toContain("returnToBoard: () => this.returnToBoardPosition()")
    })

    it("the bench drag bridge reports cancel events as cancelled, never as a release", () => {
        // React is not rendered in this repo's tests, so the bridge contract is read from source.
        const source = readFileSync(join(process.cwd(), "src/ui/CharacterStoreDrawer/BenchItem.tsx"), "utf8")

        expect(source).toContain("finish(ev.clientX, ev.clientY, isCancelEventType(ev.type))")
        expect(source).toContain("finish(t.clientX, t.clientY, isCancelEventType(ev.type))")
        expect(source).toContain('window.addEventListener("pointercancel", onPointerUp')
        expect(source).toContain('window.addEventListener("touchcancel", onTouchEnd')
        expect(source).toContain("() => finish(clientX, clientY, true)")
        expect(source).toContain("const payload: UiDragEndPayload = { clientX: cx, clientY: cy, cancelled }")
        expect(isCancelEventType("touchcancel")).toBe(true)
        expect(isCancelEventType("touchend")).toBe(false)

        const game = readFileSync(join(process.cwd(), "src/game/scenes/Game.ts"), "utf8")
        expect(game).toContain("cancelled: Boolean(cancelled)")
    })

    it("stores in the bench only on a real release inside the bench area", () => {
        expect(benchBridgeEvent({ inside: true })).toBe("bench-drop")
        expect(benchBridgeEvent({ inside: true, cancelled: true })).toBe("bench-cancel")
        expect(benchBridgeEvent({ inside: false })).toBe("bench-cancel")
        expect(benchBridgeEvent({ inside: false, cancelled: true })).toBe("bench-cancel")
    })
})
