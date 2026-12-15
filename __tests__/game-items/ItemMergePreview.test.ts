import { describe, expect, it } from "vitest"
import { ItemMergePreview, type CombineItemKeys, type MergePreviewSubject } from "../../src/game/systems/Items/ItemMergePreview"

// Recipe table owned by the test: the preview only needs "some pair combines into
// some key", so neither the real registry nor any balance value is involved.
const RECIPES: Record<string, string> = {
    "alpha+alpha": "double-alpha",
    "alpha+beta": "alpha-beta",
}

const combine: CombineItemKeys = (first, second) => RECIPES[[first, second].sort().join("+")] ?? null

function subject(id: string, key: string): MergePreviewSubject {
    return { id, key }
}

describe("ItemMergePreview", () => {
    const dragged = subject("dragged", "alpha")
    const sameKind = subject("slot-1", "alpha")
    const otherKind = subject("slot-2", "beta")
    const incompatible = subject("slot-3", "gamma")

    it("switches the result immediately between two compatible targets, including equal keys", () => {
        const preview = new ItemMergePreview(combine)

        const first = preview.update(dragged, sameKind)
        expect(first).toEqual({ changed: true, targetId: sameKind.id, resultKey: combine(dragged.key, sameKind.key) })

        const second = preview.update(dragged, otherKind)
        expect(second).toEqual({ changed: true, targetId: otherKind.id, resultKey: combine(dragged.key, otherKind.key) })
        expect(second.resultKey).not.toBe(first.resultKey)
    })

    it("switches target between two slots holding the same kind of item", () => {
        const preview = new ItemMergePreview(combine)
        const twin = subject("slot-4", sameKind.key)

        preview.update(dragged, sameKind)
        const next = preview.update(dragged, twin)

        expect(next.changed).toBe(true)
        expect(next.targetId).toBe(twin.id)
    })

    it("does not report a change while hovering the same target", () => {
        const preview = new ItemMergePreview(combine)

        preview.update(dragged, otherKind)
        const repeated = preview.update(dragged, otherKind)

        expect(repeated.changed).toBe(false)
        expect(repeated.resultKey).toBe(combine(dragged.key, otherKind.key))
    })

    it.each([
        ["its own slot", dragged],
        ["an incompatible item", incompatible],
        ["an empty spot", undefined],
    ])("leaves no recipe behind over %s", (_label, target) => {
        const preview = new ItemMergePreview(combine)
        preview.update(dragged, otherKind)

        const update = preview.update(dragged, target)

        expect(update).toEqual({ changed: true, targetId: null, resultKey: null })
        expect(preview.currentResultKey).toBeNull()
        expect(preview.currentTargetId).toBeNull()
    })

    it("clears the preview when the drag ends and reports whether there was one", () => {
        const preview = new ItemMergePreview(combine)
        preview.update(dragged, sameKind)

        expect(preview.clear()).toBe(true)
        expect(preview.currentResultKey).toBeNull()
        expect(preview.clear()).toBe(false)
    })
})
