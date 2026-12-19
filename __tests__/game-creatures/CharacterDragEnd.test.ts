import { describe, expect, it, vi } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { hydrateOrDiscard } from "../../src/game/creature/character/CharacterHydration"
import { isCancelEventType, isCancelledDragEvent } from "../../src/game/creature/character/DragEnd"
import { DragSession } from "../../src/game/creature/character/DragSession"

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
    it.each(["mouseup", "touchend", "pointerup", "pointercancel", "touchcancel", "blur", "unknown"])("consumes %s over a merchant only once", type => {
        const host = { isIdle: () => true, suspendPhysics: vi.fn(), clearFeedback: vi.fn(), restorePresence: vi.fn(), returnToBoard: vi.fn(), notifyCancelled: vi.fn() }
        const session = new DragSession(host)
        session.start()
        const voluntary = ["mouseup", "touchend", "pointerup"].includes(type)
        expect(session.end({ cancelled: isCancelledDragEvent({ type }) })).toBe(voluntary ? "drop" : "revert")
        expect(session.end({ cancelled: false })).toBe("ignore")
        expect(host.returnToBoard).toHaveBeenCalledTimes(voluntary ? 0 : 1)
        expect(host.clearFeedback).toHaveBeenCalledOnce()
        expect(host.suspendPhysics).toHaveBeenCalledOnce()
        expect(host.restorePresence).toHaveBeenCalledOnce()
    })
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
        const finish = source.slice(source.indexOf("const finish = "), source.indexOf("window.addEventListener(\"pointerup\""))
        const host = source.slice(source.indexOf("new DragSession({"), source.indexOf("merging = false"))

        // The global cancel ends the session itself (behavior covered in DragSession.test.ts).
        expect(finish).toContain("if (cancelled) this.dragSession.cancel({ notify: false })")
        expect(host).toContain("clearFeedback: () => this.finishDragVisuals()")
        expect(host).toContain("this.setVisible(true)")
        expect(host).toContain("this.body.enable = true")
        expect(host).toContain("returnToBoard: () => this.returnToBoardPosition()")
    })

})
