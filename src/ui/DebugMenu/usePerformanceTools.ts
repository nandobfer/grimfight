import { useCallback, useSyncExternalStore } from "react"
import type { Game } from "../../game/scenes/Game"
import { EventBus } from "../../game/tools/EventBus"
import type { PerformanceMonitorState } from "../../game/systems/Performance/PerformanceMonitor"
import { SoakReport, SoakRunnerState, soakReportStore } from "../../game/systems/Performance/SoakRunner"
import { CrowdReport, CrowdScenarioState, crowdReportStore } from "../../game/systems/Performance/CrowdScenario"

interface SceneStore<T> {
    subscribe(listener: () => void): () => void
    getState(): T
}

/**
 * Subscribe to a store owned by the scene. The scene creates new stores when it
 * restarts (same Game instance, new create()), so the subscription follows
 * `game-ready` to move to the current store instead of keeping the disposed one.
 */
function useSceneStore<T>(game: Game, select: (game: Game) => SceneStore<T>): T {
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

const selectMonitor = (game: Game): SceneStore<PerformanceMonitorState> => game.performanceMonitor
const selectSoak = (game: Game): SceneStore<SoakRunnerState> => game.soakRunner
const selectCrowd = (game: Game): SceneStore<CrowdScenarioState> => game.crowdScenario

export const usePerformanceMonitorState = (game: Game) => useSceneStore(game, selectMonitor)

export const useSoakRunnerState = (game: Game) => useSceneStore(game, selectSoak)

export const useLastSoakReport = (): SoakReport | null => useSyncExternalStore(soakReportStore.subscribe, soakReportStore.get)

export const useCrowdScenarioState = (game: Game) => useSceneStore(game, selectCrowd)

export const useLastCrowdReport = (): CrowdReport | null => useSyncExternalStore(crowdReportStore.subscribe, crowdReportStore.get)
