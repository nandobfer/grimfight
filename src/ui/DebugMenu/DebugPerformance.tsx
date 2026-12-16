import React from "react"
import { Box, Button, FormControlLabel, Switch } from "@mui/material"
import { Game } from "../../game/scenes/Game"
import { downloadSoakReport } from "./performanceFormat"
import { useCrowdScenarioState, useLastSoakReport, usePerformanceMonitorState, useSoakRunnerState } from "./usePerformanceTools"

interface DebugPerformanceProps {
    game: Game
}

/** Debug menu switch for the performance monitor (off by default, never persisted). */
export const DebugPerformance: React.FC<DebugPerformanceProps> = (props) => {
    const monitor = usePerformanceMonitorState(props.game)
    const lastReport = useLastSoakReport()
    const soak = useSoakRunnerState(props.game)
    const crowd = useCrowdScenarioState(props.game)

    return (
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1 }}>
            <FormControlLabel
                control={<Switch size="small" checked={monitor.enabled} disabled={soak.status === "running" || crowd.status === "running"} onChange={(_, checked) => props.game.performanceMonitor.setEnabled(checked)} />}
                label="performance monitor"
                slotProps={{ typography: { variant: "body2" } }}
            />
            {lastReport && (
                <Button size="small" onClick={() => downloadSoakReport(lastReport)}>
                    last report
                </Button>
            )}
        </Box>
    )
}
