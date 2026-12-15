import { describe, expect, it, vi } from "vitest"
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

    it("stores in the bench only on a real release inside the bench area", () => {
        expect(benchBridgeEvent({ inside: true })).toBe("bench-drop")
        expect(benchBridgeEvent({ inside: true, cancelled: true })).toBe("bench-cancel")
        expect(benchBridgeEvent({ inside: false })).toBe("bench-cancel")
        expect(benchBridgeEvent({ inside: false, cancelled: true })).toBe("bench-cancel")
    })
})
