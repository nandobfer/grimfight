type Listener = (...args: never[]) => void

export interface DestroyableSpriteLike {
    once(event: "destroy", fn: Listener): unknown
    destroy(fromScene?: boolean): void
}

export interface SceneEventsLike {
    once(event: string, fn: Listener): unknown
    off(event: string, fn?: Listener): unknown
}

export const GAME_OVER_EVENT = "gameover"

/**
 * Destroy the item sprite when the run ends, and drop that scene subscription as soon as
 * the sprite is destroyed for any other reason (floor rebuilt, item consumed), so items
 * created and discarded during a run do not pile up `gameover` listeners on the scene.
 */
export function bindItemSpriteLifecycle(sprite: DestroyableSpriteLike, sceneEvents: SceneEventsLike, onDestroy?: () => void): void {
    const destroyOnGameOver = () => sprite.destroy(true)
    sceneEvents.once(GAME_OVER_EVENT, destroyOnGameOver)
    sprite.once("destroy", () => {
        sceneEvents.off(GAME_OVER_EVENT, destroyOnGameOver)
        onDestroy?.()
    })
}
