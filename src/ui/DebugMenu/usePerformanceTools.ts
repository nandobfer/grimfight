import { useSyncExternalStore } from "react"
import type { Game } from "../../game/scenes/Game"
import type { PerformanceMonitorState } from "../../game/systems/Performance/PerformanceMonitor"
import { SoakReport, SoakRunnerState, soakReportStore } from "../../game/systems/Performance/SoakRunner"
import { CrowdReport, CrowdScenarioState, crowdReportStore } from "../../game/systems/Performance/CrowdScenario"
import { type SceneStore, useSceneStore } from "../hooks/useSceneStore"

const selectMonitor = (game: Game): SceneStore<PerformanceMonitorState> => game.performanceMonitor
const selectSoak = (game: Game): SceneStore<SoakRunnerState> => game.soakRunner
const selectCrowd = (game: Game): SceneStore<CrowdScenarioState> => game.crowdScenario

export const usePerformanceMonitorState = (game: Game) => useSceneStore(game, selectMonitor)

export const useSoakRunnerState = (game: Game) => useSceneStore(game, selectSoak)

export const useLastSoakReport = (): SoakReport | null => useSyncExternalStore(soakReportStore.subscribe, soakReportStore.get)

export const useCrowdScenarioState = (game: Game) => useSceneStore(game, selectCrowd)

export const useLastCrowdReport = (): CrowdReport | null => useSyncExternalStore(crowdReportStore.subscribe, crowdReportStore.get)
