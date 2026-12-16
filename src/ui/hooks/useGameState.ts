import { useEffect, useState } from "react"
import type { GameState } from "../../game/scenes/Game"
import { EventBus } from "../../game/tools/EventBus"

/** Current round state of the scene (`idle` or `fighting`), following its `gamestate` event. */
export function useGameState(initial: GameState): GameState {
    const [state, setState] = useState<GameState>(initial)

    useEffect(() => {
        const handler = (next: GameState) => setState(next)
        EventBus.on("gamestate", handler)
        return () => {
            EventBus.off("gamestate", handler)
        }
    }, [])

    return state
}
