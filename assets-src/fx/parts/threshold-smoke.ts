export function plume(t: number, r: () => number) {
    return Array.from({ length: 17 }, (_, i) => {
        const theta = i * 2.4 + t * 5,
            d = 1 - i / 17
        const x = d * 40 * Math.cos(theta),
            y = d * 26 * Math.sin(theta)
        const radius = 10 + r() * 8 + (1 - d) * 6
        return `<ellipse cx="${x}" cy="${y}" rx="${radius * 1.12}" ry="${radius}" fill="url(#mist)"/>`
    }).join("")
}
