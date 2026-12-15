import type { MetricValue } from "../../game/systems/Performance/PerformanceMetrics"
import type { SoakReport } from "../../game/systems/Performance/SoakRunner"
import type { CrowdReport } from "../../game/systems/Performance/CrowdScenario"

export type MetricUnit = "ms" | "fps" | "count" | "bytes" | "speed"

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
