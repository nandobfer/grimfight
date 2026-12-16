/** Scene surface read by the preparation guard (the Game scene, or a plain double in tests). */
export interface PreparationScene {
    state: string
    canPrepare?(): boolean
}

/**
 * Whether the player can prepare right now (buy, sell, reroll, bench, summon, drag, items,
 * augments, item choices): only in `idle` and never while the end of a battle waits for its
 * resolution (see RoundFlow.canPrepare).
 */
export function isPreparing(scene: PreparationScene | undefined): boolean {
    if (!scene) return false
    return typeof scene.canPrepare === "function" ? scene.canPrepare() : scene.state === "idle"
}
