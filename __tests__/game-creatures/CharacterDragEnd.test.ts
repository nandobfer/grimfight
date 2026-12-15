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
        const cancelDrag = source.slice(source.indexOf("private cancelDrag()"), source.indexOf("private finishDragVisuals()"))

        expect(finish).toContain("if (cancelled) this.cancelDrag()")
        expect(cancelDrag).toContain("this.dragging = false")
        expect(cancelDrag).toContain("this.finishDragVisuals()")
        expect(cancelDrag).toContain("this.setVisible(true)")
        expect(cancelDrag).toContain("this.body.enable = true")
        expect(cancelDrag).toContain("this.returnToBoardPosition()")
        // After cancelling, late drag/dragend events commit nothing.
        expect(source).toContain('if (!this.dragging || this.scene.state !== "idle") return')
        expect(source).toContain("if (!this.scene || !this.dragging) return")
    })

    it("stores in the bench only on a real release inside the bench area", () => {
        expect(benchBridgeEvent({ inside: true })).toBe("bench-drop")
        expect(benchBridgeEvent({ inside: true, cancelled: true })).toBe("bench-cancel")
        expect(benchBridgeEvent({ inside: false })).toBe("bench-cancel")
        expect(benchBridgeEvent({ inside: false, cancelled: true })).toBe("bench-cancel")
    })
})
