import React, { useState } from "react"
import { Box, Button, Divider, IconButton, LinearProgress, Paper, TextField, Tooltip, Typography } from "@mui/material"
import { Close } from "@mui/icons-material"
import { Game } from "../../game/scenes/Game"
import type { MetricValue, PerformanceSnapshot } from "../../game/systems/Performance/PerformanceMetrics"
import { defaultSoakConfig } from "../../game/systems/Performance/SoakRunner"
import { applyDeclaredRefreshRateInput, downloadSoakReport, formatMetric, formatNumber, metricHint, MetricUnit } from "./performanceFormat"
import { useLastSoakReport, usePerformanceMonitorState, useSoakRunnerState } from "./usePerformanceTools"

interface PerformancePanelProps {
    game: Game
}

interface RowProps {
    label: string
    metric?: MetricValue
    unit: MetricUnit
    text?: string
}

const Row: React.FC<RowProps> = ({ label, metric, unit, text }) => (
    <Tooltip title={metricHint(metric) ?? ""} placement="right" disableInteractive>
        <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
            <Typography variant="caption" color="text.secondary">
                {label}
            </Typography>
            <Typography variant="caption" sx={{ fontFamily: "monospace" }}>
                {text ?? formatMetric(metric, unit)}
            </Typography>
        </Box>
    </Tooltip>
)

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
    <Box sx={{ display: "flex", flexDirection: "column" }}>
        <Typography variant="overline" sx={{ lineHeight: 1.6 }}>
            {title}
        </Typography>
        {children}
    </Box>
)

/** Lets the person measuring declare the monitor rate the budget and drops are measured against. */
const ReferenceRateInput: React.FC<{ game: Game }> = ({ game }) => {
    const [value, setValue] = useState(() => (game.performanceMonitor.declaredReferenceHz ? String(game.performanceMonitor.declaredReferenceHz) : ""))
    const [error, setError] = useState<string>()
    const apply = (next: string) => {
        setValue(next)
        const result = applyDeclaredRefreshRateInput(next, game.performanceMonitor)
        setError(result.kind === "invalid" ? `not applied: ${result.reason}` : undefined)
    }

    return (
        <TextField
            label="monitor Hz (empty = observed)"
            value={value}
            onChange={(ev) => apply(ev.target.value)}
            error={Boolean(error)}
            helperText={error}
            slotProps={{ htmlInput: { inputMode: "decimal" } }}
            size="small"
            variant="standard"
        />
    )
}

const SnapshotView: React.FC<{ snapshot: PerformanceSnapshot }> = ({ snapshot }) => {
    const { frame, pacing, phases, counts, memory } = snapshot

    return (
        <>
            <Section title="frame">
                <Row label="fps" metric={frame.fps} unit="fps" />
                <Row label="loop fps" metric={frame.loopFps} unit="fps" />
                <Row label="avg" metric={frame.average} unit="ms" />
                <Row label="p95" metric={frame.p95} unit="ms" />
                <Row label="p99" metric={frame.p99} unit="ms" />
                <Row label="max" metric={frame.max} unit="ms" />
                <Row label="samples" unit="count" text={String(frame.samples)} />
            </Section>
            <Section title="pacing">
                <Row label="display (reference)" metric={pacing.refreshRate} unit="hz" />
                <Row label="cadence" metric={pacing.cadence} unit="hz" />
                <Row label="budget" metric={pacing.budget} unit="ms" />
                <Row
                    label="dropped frames"
                    metric={pacing.droppedFrames}
                    unit="count"
                    text={`${formatMetric(pacing.droppedFrames, "count")} (${formatMetric(pacing.droppedRatio, "percent")})`}
                />
                <Row label="physics step" metric={pacing.physicsRate} unit="hz" />
            </Section>
            <Section title="phases (avg / p95)">
                <Row label="logic + physics" unit="ms" text={`${formatMetric(phases.logic.average, "ms")} / ${formatMetric(phases.logic.p95, "ms")}`} />
                <Row label="physics" metric={phases.physics.average} unit="ms" text={`${formatMetric(phases.physics.average, "ms")} / ${formatMetric(phases.physics.p95, "ms")}`} />
                <Row label="render cpu" metric={phases.renderCpu.average} unit="ms" text={`${formatMetric(phases.renderCpu.average, "ms")} / ${formatMetric(phases.renderCpu.p95, "ms")}`} />
                <Row label="gpu" metric={phases.gpu} unit="ms" />
            </Section>
            <Section title="scene">
                <Row label="state / speed" unit="count" text={`${snapshot.gameState} / ${formatNumber(snapshot.gameSpeed, "speed")}`} />
                <Row label="creatures" metric={counts.creatures} unit="count" />
                <Row label="player / enemy alive" unit="count" text={`${formatMetric(counts.playerCreatures, "count")} / ${formatMetric(counts.enemyCreatures, "count")}`} />
                <Row label="projectiles" metric={counts.projectiles} unit="count" />
                <Row label="display objects" metric={counts.displayObjects} unit="count" />
                <Row label="update list" metric={counts.updateListObjects} unit="count" />
                <Row label="bodies / colliders" unit="count" text={`${formatMetric(counts.physicsBodies, "count")} / ${formatMetric(counts.colliders, "count")}`} />
                <Row label="timers" metric={counts.timers} unit="count" />
                <Row label="tweens" metric={counts.tweens} unit="count" />
                <Row
                    label="pre / update / post listeners"
                    unit="count"
                    text={`${formatMetric(counts.preUpdateListeners, "count")} / ${formatMetric(counts.updateListeners, "count")} / ${formatMetric(counts.postUpdateListeners, "count")}`}
                />
                <Row label="EventBus listeners" metric={counts.eventBusListeners} unit="count" />
                <Row label="scene event listeners" metric={counts.sceneEventListeners} unit="count" />
                <Row label="creature listeners" metric={counts.creatureListeners} unit="count" />
                <Row label="modifier scopes" metric={counts.modifierScopes} unit="count" />
                <Row label="graphics preset" unit="count" text={snapshot.graphicsPreset ?? "n/a"} />
                <Row label="lights / dynamic" unit="count" text={`${formatMetric(counts.lights, "count")} / ${formatMetric(counts.dynamicLights, "count")}`} />
                <Row label="post FX objects" metric={counts.postFxObjects} unit="count" />
                <Row
                    label="emitters / particles"
                    unit="count"
                    text={`${formatMetric(counts.particleEmitters, "count")} / ${formatMetric(counts.aliveParticles, "count")}`}
                />
                <Row label="textures" metric={counts.textures} unit="count" />
                <Row label="bag items" metric={counts.inventoryItems} unit="count" />
            </Section>
            <Section title="memory">
                <Row label="textures RGBA (est.)" metric={memory.textureRgbaBytes} unit="bytes" />
                <Row label="heap used" metric={memory.heapUsedBytes} unit="bytes" />
                <Row label="heap total" metric={memory.heapTotalBytes} unit="bytes" />
                <Row label="heap limit" metric={memory.heapLimitBytes} unit="bytes" />
            </Section>
        </>
    )
}

/**
 * Floating readout of the performance monitor plus the soak script controls.
 * Renders nothing while the monitor is disabled. Only the panel itself receives
 * pointer events, so the canvas around it keeps its drag and drop.
 */
export const PerformancePanel: React.FC<PerformancePanelProps> = ({ game }) => {
    const monitor = usePerformanceMonitorState(game)
    const soak = useSoakRunnerState(game)
    const lastReport = useLastSoakReport()
    const [rounds, setRounds] = useState(String(defaultSoakConfig.rounds))

    if (!monitor.enabled) return null

    const running = soak.status === "running"
    const startSoak = () => {
        game.soakRunner.start({ rounds: Number(rounds) })
    }

    return (
        <Paper
            data-testid="performance-panel"
            sx={{
                position: "absolute",
                left: { xs: 8, sm: 24, md: 40 },
                bottom: { xs: 88, sm: 104, md: 128 },
                width: { xs: 220, sm: 280 },
                maxHeight: { xs: "50vh", sm: "60vh" },
                overflowY: "auto",
                padding: 1,
                display: "flex",
                flexDirection: "column",
                gap: 0.5,
                pointerEvents: "auto",
                opacity: 0.92,
                zIndex: 1,
            }}
        >
            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <Typography variant="subtitle2">performance</Typography>
                <IconButton size="small" aria-label="Close performance monitor" disabled={running} onClick={() => game.performanceMonitor.disable()}>
                    <Close fontSize="small" />
                </IconButton>
            </Box>

            {monitor.snapshot ? <SnapshotView snapshot={monitor.snapshot} /> : <Typography variant="caption">waiting for samples…</Typography>}
            <ReferenceRateInput game={game} />

            <Divider />
            <Section title="soak test">
                {running ? (
                    <>
                        <Typography variant="caption">
                            round {soak.round}/{soak.totalRounds} · wins {soak.victories} · losses {soak.defeats}
                        </Typography>
                        <LinearProgress variant="determinate" value={soak.totalRounds ? (soak.round / soak.totalRounds) * 100 : 0} />
                        <Button size="small" color="error" onClick={() => game.soakRunner.cancel()}>
                            cancel and reload save
                        </Button>
                    </>
                ) : (
                    <Box sx={{ display: "flex", alignItems: "flex-end", gap: 1 }}>
                        <TextField
                            type="number"
                            label="rounds"
                            value={rounds}
                            onChange={(ev) => setRounds(ev.target.value.replace(/\D/g, ""))}
                            size="small"
                            variant="standard"
                            sx={{ width: 64 }}
                        />
                        <Button size="small" variant="outlined" disabled={(monitor.snapshot?.gameState ?? game.state) !== "idle" || !Number(rounds)} onClick={startSoak}>
                            start
                        </Button>
                    </Box>
                )}
                {lastReport && !running && (
                    <>
                        <Button size="small" onClick={() => downloadSoakReport(lastReport)}>
                            export report ({lastReport.status}, {lastReport.totals.rounds} rounds)
                        </Button>
                        {lastReport.reason && (
                            <Typography variant="caption" color="warning.main">
                                {lastReport.reason}
                            </Typography>
                        )}
                    </>
                )}
            </Section>
        </Paper>
    )
}
