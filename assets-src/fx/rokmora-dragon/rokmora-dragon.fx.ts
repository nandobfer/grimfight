import { figure, tau } from "../parts/celestial.ts"

export const dragon = figure(
    "dragon",
    1442,
    ["#ed7722", "#ffdf86"],
    "M-20 4 Q-18 12 -10 6 Q-6 2 -1 6 Q8 13 13 6 Q15 2 9 0 L1 -2 -5 -8 2 -7 -3 -12 9 -9 13 -5 20 -4 18 0 12 -1 M17 2 11 1 M3 -2 Q-8 0 -6 4",
    [
        [-20, 4],
        [-10, 6],
        [0, 6],
        [12, 7],
        [1, -2],
        [-3, -12],
        [9, -9],
        [20, -4],
    ],
    {
        id: "scales",
        draw: (t) => `<path d="M0 -10 10 -8 14 -4 19 -4 12 -2 2 -4Z M-6 -4 -13 -3 -7 0 -14 3 -3 1Z" fill="url(#facet)"/>
        <path d="M6 -7 12 -6 10 -4Z" fill="#451526"/><circle cx="10" cy="-5.4" r=".85" fill="white"/>
        <path d="M-9 6 Q-5 3 -1 6 T11 7" fill="none" stroke="white" stroke-dasharray="1 3" stroke-dashoffset="${-8 * t}" opacity="${0.65 + 0.3 * Math.cos(t * tau)}"/>`,
    },
)
