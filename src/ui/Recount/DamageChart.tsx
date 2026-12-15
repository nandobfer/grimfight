import { memo } from "react"
import type { DamageMeterSnapshot, HealingMeterSnapshot } from "../../game/tools/DamageChart"
import { MeterComponent } from "./MeterComponent"

interface DamageChartProps {
    charts: readonly (DamageMeterSnapshot | HealingMeterSnapshot)[]
    highestvalue: number
}

export const GroupChart = memo((props: DamageChartProps) => {
    return props.charts
        .slice()
        .sort((a, b) => b.total - a.total)
        .map((m) => <MeterComponent key={m.character.id} highest_damage={props.highestvalue} meter={m} />)
})
