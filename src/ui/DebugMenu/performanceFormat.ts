import type { MetricValue } from "../../game/systems/Performance/PerformanceMetrics"
import type { SoakReport } from "../../game/systems/Performance/SoakRunner"
import type { CrowdReport } from "../../game/systems/Performance/CrowdScenario"
import { MAX_FRAME_INTERVAL_MS, MIN_FRAME_INTERVAL_MS } from "../../game/systems/Performance/FramePacing"

export type MetricUnit = "ms" | "fps" | "count" | "bytes" | "speed" | "hz" | "percent"

export const UNAVAILABLE_LABEL = "n/a"
export const ESTIMATED_PREFIX = "~"

export function formatBytes(bytes: number): string {
    if (!Number.isFinite(bytes)) return UNAVAILABLE_LABEL
    const units = ["B", "KB", "MB", "GB"]
    let value = Math.max(0, bytes)
    let unit = 0
    while (value >= 1024 && unit < units.length - 1) {
        value /= 1024
        unit += 1
    }
    return `${value.toFixed(unit === 0 ? 0 : 1)} ${units[unit]}`
}

export function formatNumber(value: number, unit: MetricUnit): string {
    if (!Number.isFinite(value)) return UNAVAILABLE_LABEL
    switch (unit) {
        case "ms":
            return `${value.toFixed(2)} ms`
        case "fps":
            return value.toFixed(1)
        case "bytes":
            return formatBytes(value)
        case "speed":
            return `${value.toFixed(2)}×`
        case "count":
            return String(Math.round(value))
        case "hz":
            return `${Math.round(value)} Hz`
        case "percent":
            return `${(value * 100).toFixed(1)}%`
    }
}

/** Display text: never a made-up number for unavailable metrics, "~" for estimates. */
export function formatMetric(metric: MetricValue | undefined, unit: MetricUnit): string {
    if (!metric || metric.status === "unavailable") return UNAVAILABLE_LABEL
    const text = formatNumber(metric.value, unit)
    return metric.status === "estimated" ? `${ESTIMATED_PREFIX}${text}` : text
}

/** Tooltip/explanation for a metric (unavailability reason or measurement note). */
export function metricHint(metric: MetricValue | undefined): string | undefined {
    if (!metric) return undefined
    if (metric.status === "unavailable") return metric.reason
    const kind = metric.status === "estimated" ? "estimated" : "measured"
    return metric.note ? `${kind}: ${metric.note}` : kind
}

/** Lowest and highest monitor rates the panel accepts as a declared reference (same range as real display frames). */
export const MIN_DECLARED_REFRESH_HZ = 1000 / MAX_FRAME_INTERVAL_MS
export const MAX_DECLARED_REFRESH_HZ = 1000 / MIN_FRAME_INTERVAL_MS

export type DeclaredRefreshRateInput = { kind: "observed" } | { kind: "declared"; hz: number } | { kind: "invalid"; reason: string }

/**
 * Parse the whole "monitor Hz" text: empty means use the observed reference; a decimal rate
 * (dot or comma, e.g. 143.98) is kept as typed. Anything else, or a rate outside the range of
 * real displays, is rejected instead of being turned into a different number.
 */
export function parseDeclaredRefreshRate(text: string): DeclaredRefreshRateInput {
    const trimmed = text.trim()
    if (trimmed === "") return { kind: "observed" }
    if (!/^\d+([.,]\d+)?$/.test(trimmed)) return { kind: "invalid", reason: "use a number such as 144 or 143.98" }

    const hz = Number(trimmed.replace(",", "."))
    if (!Number.isFinite(hz) || hz < MIN_DECLARED_REFRESH_HZ || hz > MAX_DECLARED_REFRESH_HZ) {
        return { kind: "invalid", reason: `between ${Math.round(MIN_DECLARED_REFRESH_HZ)} and ${Math.round(MAX_DECLARED_REFRESH_HZ)} Hz` }
    }
    return { kind: "declared", hz }
}

/**
 * Path the panel uses to update the reference: only a valid entry reaches the monitor; an
 * invalid one leaves the current reference untouched and returns the reason to show.
 */
export function applyDeclaredRefreshRateInput(text: string, monitor: { setDeclaredReferenceHz(hz: number | null): void }): DeclaredRefreshRateInput {
    const parsed = parseDeclaredRefreshRate(text)
    if (parsed.kind === "observed") monitor.setDeclaredReferenceHz(null)
    else if (parsed.kind === "declared") monitor.setDeclaredReferenceHz(parsed.hz)
    return parsed
}

export function soakReportFileName(report: SoakReport): string {
    const stamp = report.finishedAt.replace(/[:.]/g, "-")
    return `grimfight-soak-${report.environment.appVersion}-${stamp}.json`
}

export function crowdReportFileName(report: CrowdReport): string {
    const stamp = report.finishedAt.replace(/[:.]/g, "-")
    const { units, layout, strategy } = report.config
    return `grimfight-crowd-${units}-${layout}-${strategy}-${report.environment.appVersion}-${stamp}.json`
}

function downloadJson(data: unknown, fileName: string): void {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement("a")
    anchor.href = url
    anchor.download = fileName
    anchor.click()
    // Revoke on the next task so the download has started.
    window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

/** Download the soak report as JSON (browser only; nothing is persisted). */
export function downloadSoakReport(report: SoakReport): void {
    downloadJson(report, soakReportFileName(report))
}

/** Download the crowd scenario report as JSON (browser only; nothing is persisted). */
export function downloadCrowdReport(report: CrowdReport): void {
    downloadJson(report, crowdReportFileName(report))
}
