import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { DragSession, DragSessionHost } from "../../src/game/creature/character/DragSession"

/** A unit on a board cell that can be dragged, plus the scene phase. */
function makeUnit() {
    const cell = { x: 10, y: 20 }
    const unit = {
        phase: "idle" as "idle" | "fighting",
        position: { ...cell },
        feedbackOn: false,
        visible: true,
        bodyEnabled: true,
        notifications: 0,
    }
    const host: DragSessionHost = {
        isIdle: () => unit.phase === "idle",
        suspendPhysics: () => void (unit.bodyEnabled = false),
        clearFeedback: () => void (unit.feedbackOn = false),
        restorePresence: () => {
            unit.visible = true
            unit.bodyEnabled = true
        },
        returnToBoard: () => void (unit.position = { ...cell }),
        notifyCancelled: () => void (unit.notifications += 1),
    }
    const session = new DragSession(host)
    const startDrag = () => {
        const started = session.start()
        if (started) unit.feedbackOn = true
        return started
    }
    const dragTo = (x: number, y: number) => {
        if (session.canMove()) unit.position = { x, y }
    }
    /** Stands in for the round moving the unit during combat. */
    const fightMoveTo = (x: number, y: number) => void (unit.position = { x, y })
    return { unit, cell, session, startDrag, dragTo, fightMoveTo }
}

describe("DragSession", () => {
    it("starting the round mid-drag ends the drag, and a later blur never teleports the fighting unit", () => {
        const { unit, cell, session, startDrag, dragTo, fightMoveTo } = makeUnit()
        expect(startDrag()).toBe(true)
        expect(unit.bodyEnabled).toBe(false)
        dragTo(99, 99)

        // Phase change: the scene cancels pending drags while still preparing, then fights.
        session.cancel({ notify: true })
        unit.phase = "fighting"
        expect(unit.bodyEnabled).toBe(true)
        expect(unit.position).toEqual(cell)
        expect(unit.feedbackOn).toBe(false)
        expect(unit.notifications).toBe(1)

        fightMoveTo(55, 66)
        // Blur arrives later (window loses focus): nothing moves the unit back.
        session.cancel({ notify: false })
        dragTo(1, 1)
        expect(session.end({ cancelled: false })).toBe("ignore")
        expect(unit.position).toEqual({ x: 55, y: 66 })
    })

    it("a cancellation that arrives during combat clears feedback but keeps the combat position", () => {
        const { unit, session, startDrag, dragTo, fightMoveTo } = makeUnit()
        startDrag()
        dragTo(99, 99)
        unit.phase = "fighting"
        fightMoveTo(55, 66)
        unit.visible = false

        session.cancel({ notify: false })

        expect(unit.position).toEqual({ x: 55, y: 66 })
        expect(unit.feedbackOn).toBe(false)
        expect(unit.visible).toBe(true)
        expect(session.isActive).toBe(false)
    })

    it("does not move with the pointer once combat started, and dragend then commits nothing", () => {
        const { unit, session, startDrag, dragTo } = makeUnit()
        startDrag()
        unit.phase = "fighting"
        dragTo(99, 99)

        expect(unit.position).not.toEqual({ x: 99, y: 99 })
        expect(session.end({ cancelled: false })).toBe("abort")
        expect(unit.bodyEnabled).toBe(true)
        expect(unit.feedbackOn).toBe(false)
    })

    it("a cancelled gesture during preparation returns the unit to its cell", () => {
        const { unit, cell, session, startDrag, dragTo } = makeUnit()
        startDrag()
        dragTo(99, 99)
        unit.visible = false
        unit.bodyEnabled = false

        session.cancel({ notify: false })

        expect(unit.position).toEqual(cell)
        expect(unit.visible).toBe(true)
        expect(unit.bodyEnabled).toBe(true)
        expect(session.end({ cancelled: true })).toBe("ignore")
    })

    it("only drags started while preparing exist; a normal release may drop, a cancel release reverts", () => {
        const fighting = makeUnit()
        fighting.unit.phase = "fighting"
        expect(fighting.startDrag()).toBe(false)

        const dropping = makeUnit()
        dropping.startDrag()
        expect(dropping.session.end({ cancelled: false })).toBe("drop")
        expect(dropping.unit.bodyEnabled).toBe(true)

        const reverting = makeUnit()
        reverting.startDrag()
        reverting.dragTo(99, 99)
        expect(reverting.session.end({ cancelled: true })).toBe("revert")
        expect(reverting.unit.position).toEqual(reverting.cell)
    })
})

describe("phase change cancels pending drags", () => {
    const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8")

    it("entering combat goes through the single cancellation point before the state changes", () => {
        const game = read("src/game/scenes/Game.ts")
        const changeState = game.slice(game.indexOf("changeState(state: GameState) {"), game.indexOf("cancelPendingDrags() {"))
        const cancel = game.slice(game.indexOf("cancelPendingDrags() {"), game.indexOf("startRound() {"))

        expect(changeState.indexOf('if (state === "fighting") this.cancelPendingDrags()')).toBeGreaterThan(-1)
        expect(changeState.indexOf("this.cancelPendingDrags()")).toBeLessThan(changeState.indexOf("this.state = state"))
        expect(cancel).toContain("this.playerTeam.cancelDrags()")
        expect(cancel).toContain("this.preparation?.cancel()")
    })

    it("Character routes every drag event through its DragSession", () => {
        const character = read("src/game/creature/character/Character.ts")

        expect(character).toContain("if (!this.dragSession.start()) return")
        expect(character).toContain("if (!this.dragSession.canMove()) return")
        expect(character).toContain("if (cancelled) this.dragSession.cancel({ notify: false })")
        expect(character).toContain('if (outcome !== "drop") return')
        expect(character).toContain("this.dragSession.cancel({ notify: true })")
        expect(character).toContain("this.dragSession.dispose()")
    })
})
