import { celestial, jade, star, tau, violet } from "../parts/celestial.ts"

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

// Canvas uses the source pixels directly. Keep the same geometry and twinkle in every phase.
export const dragonStar = { ...orbitalStar, id: "rokmora-star-dragon", palette: { edge: "#ff821d", light: "#ffdf86" } }
export const chaliceStar = { ...orbitalStar, id: "rokmora-star-chalice", palette: { edge: jade[0], light: jade[1] } }
export const chargedStar = {
    ...orbitalStar,
    id: "rokmora-star-charge",
    layers: [
        ...orbitalStar.layers,
        {
            id: "charge",
            draw: (t: number) => `<circle r="${7.5 + Math.cos(t * tau)}" fill="none" stroke="#e9caff" stroke-width="1.1"/>`,
        },
    ],
}
