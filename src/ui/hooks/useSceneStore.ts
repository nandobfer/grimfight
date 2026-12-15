import { useCallback, useSyncExternalStore } from "react"
import type { Game } from "../../game/scenes/Game"
import { EventBus } from "../../game/tools/EventBus"

export interface SceneStore<T> {
    subscribe(listener: () => void): () => void
    getState(): T
}

/**
 * Subscribe to a store owned by the scene. The scene creates new stores when it
 * restarts (same Game instance, new create()), so the subscription follows
 * `game-ready` to move to the current store instead of keeping the disposed one.
 * `select` must be a stable reference (module-level function).
 */
export function useSceneStore<T>(game: Game, select: (game: Game) => SceneStore<T>): T {
    const subscribe = useCallback(
        (listener: () => void) => {
            let unsubscribeStore = select(game).subscribe(listener)
            const onGameReady = () => {
                unsubscribeStore()
                unsubscribeStore = select(game).subscribe(listener)
                listener()
            }
            EventBus.on("game-ready", onGameReady)

            return () => {
                EventBus.off("game-ready", onGameReady)
                unsubscribeStore()
            }
        },
        [game, select]
    )

    const getSnapshot = useCallback(() => select(game).getState(), [game, select])
    return useSyncExternalStore(subscribe, getSnapshot)
}
