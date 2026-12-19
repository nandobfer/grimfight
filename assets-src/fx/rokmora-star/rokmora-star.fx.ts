import { celestial, star, tau, violet } from "../parts/celestial.ts"

export const orbitalStar = celestial("star", 1444, violet, [
    { id: "core", draw: (t) => star(0, 0, 5 + 0.5 * Math.cos(t * tau)) },
    {
        id: "shards",
        draw: (t, random) =>
            [0, 1, 2]
                .map((i) => `<g transform="rotate(${120 * i + 120 * t + 32 * random()})">${star(7 * (1 - t), 0, 1.3 * Math.sin(t * Math.PI))}</g>`)
                .join(""),
    },
])
orbitalStar.width = orbitalStar.height = 26
orbitalStar.palette = { edge: "#bbcaff", light: "#ffffff" }
