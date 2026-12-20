import type { Relief } from "../../../scripts/arena-rig/normals.ts"
import { doorBars } from "./adventure.ts"
const bevel = (d: number) => Math.max(0, Math.min(1, d / 2))
export const basaltRelief: Relief = (key, u, v, a) => {
    const i = Number(key.match(/\d+/)?.[0] ?? 0)
    if (key.startsWith("crack") || key === "wear") return -a * 0.7
    if (key.startsWith("stone")) {
        for (let n = 0; n < i % 4; n++) [u, v] = [v, 1 - u]
        const x = u * 100,
            y = v * 100,
            seam = 18 + ((i * 23) % 68)
        return (
            0.7 * bevel(Math.min(x - 2, 98 - x, y - 2, 98 - y, x + y - 7)) +
            (0.06 * (x - y)) / 100 -
            (y < 16 && Math.abs(x - seam - y * 0.32) < 1 ? 0.35 : 0)
        )
    }
    if (/^(door|gate)/.test(key)) {
        if (key.endsWith("v")) [u, v] = [v, 1 - u]
        const half = key.startsWith("gate") ? 96 : 64,
            x = Math.min(u, 1 - u) * half * 2,
            y = v * 64,
            t = x + (i * half) / 5
        if (x < 8) return 1.1 * bevel(Math.min(x, 8 - x, y - 1, 63 - y)) + (Math.min(Math.abs(y-8),Math.abs(y-54)) < 2 ? .3 : 0)
        if (t >= half) return 0
        for (const bar of doorBars) if (y >= bar && y <= bar + 6) return 0.45 + 0.75 * bevel(Math.min(y - bar, bar + 6 - y))
        if (t >= half - 10) return 0.8 * bevel(Math.min(half - t, t - half + 10))
        return 0.45 * bevel(Math.min(t % 8, 8 - (t % 8)))
    }
    if (key.startsWith("wall") || /^[ns][ew]$/.test(key)) {
        const x = u * 64,
            y = v * 64,
            edges = [y, 64 - x, 64 - y, x]
        for (let n = 0; n < 4; n++)
            if (i & (1 << n) && edges[n] < 16) {
                const d = edges[n]
                return 1.2 * bevel(Math.min(d - 1, 15 - d, Math.abs(edges[(n + 1) % 4] - 32)))
            }
        const d = Math.min(...edges)
        return 0.85 * bevel(Math.min(d, Math.abs(d - 5), Math.abs(d - 10), Math.abs(d - 20)))
    }
    return a * 0.4
}
