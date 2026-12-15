// src/game/systems/Items/ItemMergePreview.ts
//
// Tracks the recipe previewed while an item is dragged over another one. It is
// Phaser-free: the combination lookup is injected (the game passes the
// `ItemRegistry` recipes), so the state transitions can be tested in Node.

/** Anything that identifies an item and its registry key. */
export interface MergePreviewSubject {
    readonly id: string
    readonly key: string
}

/** Returns the registry key produced by combining two item keys, or `null`. */
export type CombineItemKeys = (draggedKey: string, targetKey: string) => string | null

export interface MergePreviewUpdate {
    /** True when the previewed target or result differs from the previous one. */
    readonly changed: boolean
    /** Id of the item the preview points at, only while a recipe exists. */
    readonly targetId: string | null
    /** Key of the combination result, or `null` when there is nothing to preview. */
    readonly resultKey: string | null
}

export class ItemMergePreview {
    private targetId: string | null = null
    private resultKey: string | null = null

    constructor(private readonly combine: CombineItemKeys) {}

    get currentResultKey(): string | null {
        return this.resultKey
    }

    get currentTargetId(): string | null {
        return this.targetId
    }

    /**
     * Resolves the preview for `dragged` hovering `target`. The item itself, a
     * missing target and an incompatible pair all resolve to no preview.
     */
    update(dragged: MergePreviewSubject, target?: MergePreviewSubject): MergePreviewUpdate {
        const candidate = target && target.id !== dragged.id ? target : undefined
        const resultKey = candidate ? this.combine(dragged.key, candidate.key) : null
        const targetId = candidate && resultKey ? candidate.id : null

        const changed = targetId !== this.targetId || resultKey !== this.resultKey
        this.targetId = targetId
        this.resultKey = resultKey

        return { changed, targetId, resultKey }
    }

    /** Drops the current preview. Returns true when there was one to drop. */
    clear(): boolean {
        const changed = this.targetId !== null || this.resultKey !== null
        this.targetId = null
        this.resultKey = null

        return changed
    }
}
