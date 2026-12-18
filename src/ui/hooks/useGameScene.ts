import { useEffect, useState } from "react"
import { EventBus } from "../../game/tools/EventBus"
import { Game } from "../../game/scenes/Game"

export const useGameScene = () => {
    // Phaser reuses Game on restart but replaces its teams, NPCs and controllers.
    const [ready, setReady] = useState<{ game: Game | null; generation: number }>({ game: null, generation: 0 })

    useEffect(() => {
        const handler = (game: Game) => setReady(previous => ({ game, generation: previous.generation + 1 }))
        EventBus.on("game-ready", handler)

        return () => {
            EventBus.off("game-ready", handler)
        }
    }, [])

    return ready
}
