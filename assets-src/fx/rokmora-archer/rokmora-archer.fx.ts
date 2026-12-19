import { figure, violet, tau } from "../parts/celestial.ts"

export const archer = figure(
    "archer",
    1441,
    violet,
    "M-5 -11 Q7 -10 9 0 Q7 10 -5 11 L-16 0Z M-18 0H19 M13 -4 20 0 13 4 M-19 -3 -15 0 -19 3",
    [
        [-5, -11],
        [5, -7],
        [9, 0],
        [5, 7],
        [-5, 11],
        [-16, 0],
        [19, 0],
    ],
    {
        id: "arrow",
        draw: (t) => `<path fill="url(#facet)" d="M20 0 12 -4 14 0 12 4Z M-5 -11 Q5 -10 7 0 Q5 10 -5 11 Q6 10 10 0 Q6 -10 -5 -11"/>
        <ellipse cx="${13 * Math.sin(t * tau)}" rx="6" ry="2" fill="url(#halo)"/>`,
    },
)
