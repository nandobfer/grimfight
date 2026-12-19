// Sample from the interior outwards: detached specks cannot extend a plume.
export function measureGas(rgba: Uint8Array, width: number, radius: number) {
    const rays = 180
    const reach: number[] = []
    const bands = [0, 0, 0]
    const counts = [0, 0, 0]
    const spikes = new Uint16Array(Math.ceil(radius) + 1)
    let steep = 0
    for (let i = 0; i < rays; i++) {
        const angle = (i * 2 * Math.PI) / rays
        const alpha = (d: number) => {
            const x = Math.floor(width / 2 + d * Math.cos(angle))
            const y = Math.floor(width / 2 + d * Math.sin(angle))
            return rgba[4 * (y * width + x) + 3]
        }
        let tip = 0
        let abrupt = false
        for (let d = 0; d <= radius; d++) {
            const a = alpha(d)
            const band = d < radius * 0.45 ? 0 : d < radius * 0.8 ? 1 : 2
            bands[band] += a
            counts[band]++
            if (a > 8 && d <= tip + 2) tip = d
            if (band === 2) {
                if (a > Math.max(alpha(d - 3), alpha(d + 3)) + 60) spikes[d]++
                const next = alpha(d + 1)
                if (a - next > 45 || (a > 8 && next === 0)) abrupt = true
            }
        }
        reach.push(tip / radius)
        if (abrupt) steep++
    }
    const [core, body, fringe] = bands.map((sum, i) => sum / counts[i])
    return {
        core,
        body,
        fringe,
        coverage: reach.filter((d) => d >= 0.9).length / rays,
        shortest: Math.min(...reach),
        longest: Math.max(...reach),
        spike: Math.max(...spikes) / rays,
        abrupt: steep / rays,
    }
}
