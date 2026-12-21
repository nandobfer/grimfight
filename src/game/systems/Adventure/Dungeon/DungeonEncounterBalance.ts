import type { Config } from "./DungeonGenerator"

export const densities = { small: [4, 5], medium: [8, 10], large: [13, 16] }
const thresholds = { small: [30], medium: [15, 45], large: [5, 20, 50] }
export function groupCount(size: Config["size"], percentile: number) {
    const index = thresholds[size].findIndex((limit) => percentile < limit)
    return index < 0 ? densities[size][1] : densities[size][0] + index
}
export const budgets = [
    [1, 2],
    [2, 3.5],
    [3, 4.5],
]
