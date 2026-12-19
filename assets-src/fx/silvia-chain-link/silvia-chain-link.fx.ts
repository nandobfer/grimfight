import { chain } from "../parts/silvia-chain.ts"

// Two views of the same forged link; the narrow one passes through its neighbours.
const loop = "M-2.6 -3H2.6C7 -3 7 3 2.6 3H-2.6C-7 3 -7 -3 -2.6 -3Z"
export const chainLink = chain("link", 18, 14, 2, [
    {
        id: "rim",
        draw: (t, _, p) => `<path transform="scale(1 ${t ? 0.58 : 1})" d="${loop}" fill="none" stroke="${p.ink}" stroke-width="4.5"/>`,
    },
    {
        id: "metal",
        draw: (t, _, p) => `<g transform="scale(1 ${t ? 0.58 : 1})">
        <path d="${loop}" fill="none" stroke="url(#steel)" stroke-width="2.5"/>
        <path d="M-5 -2L-3 -4H1L-1 -2ZM1 2H5L3 4H0Z" fill="${p.silver}"/>
        <path d="M-3 3H2" stroke="${p.magic}"/></g>`,
    },
    { id: "glint", draw: (t, r, p) => `<ellipse cx="${r() * 5 - 2.5}" cy="${t ? -1.7 : -3}" rx="1.4" ry=".65" fill="${p.hot}"/>` },
])
