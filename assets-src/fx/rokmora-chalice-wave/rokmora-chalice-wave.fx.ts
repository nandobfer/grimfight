import { celestial, jade, star, tau } from "../parts/celestial.ts"

export const chaliceWave = celestial("chalice-wave", 1446, jade, [
    {
        id: "rim",
        opacity: [[0, 0.8], [0.25, 1], [1, 0.18]],
        draw: (t) =>
            `<g fill="none"><circle r="50" stroke="#13e891" stroke-width="5" opacity=".38"/><circle r="50" stroke="#baffed" stroke-width="1.2"/><circle r="${35 + 10 * t}" stroke="#88ffbb" stroke-dasharray="12 3" stroke-dashoffset="${30 * t}"/></g>`,
    },
    {
        id: "petals",
        opacity: [[0, 0.8], [0.25, 1], [1, 0.18]],
        draw: (t, random) =>
            Array.from(
                { length: 12 },
                (_, i) =>
                    `<g transform="rotate(${30 * i + 15 * t})"><path d="M-13 -48 Q0 ${-34 - 12 * t} 13 -48" fill="none" stroke="#85ffd9"/>${star(0, -49, 2 + Math.sin((t + random()) * tau))}</g>`,
            ).join(""),
    },
])
chaliceWave.width = chaliceWave.height = 120
chaliceWave.clip = {
    count: 9,
    fps: 9 / 0.65,
    loop: false,
    phases: [
        ["open", 0],
        ["fade", 0.6],
    ],
}
