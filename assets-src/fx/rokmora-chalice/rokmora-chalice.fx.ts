import { figure, jade, star } from "../parts/celestial.ts"

export const chalice = figure(
    "chalice",
    1443,
    jade,
    "M-11 -8 Q0 -13 11 -8 Q0 -4 -11 -8 Q-8 2 0 3 Q8 2 11 -8 M0 3V8 L-7 11H7L0 8 M-10 -6 C-19 -10 -16 1 -5 1 M10 -6 C19 -10 16 1 5 1",
    [
        [-11, -8],
        [11, -8],
        [0, 3],
        [0, 8],
        [-7, 11],
        [7, 11],
    ],
    {
        id: "nectar",
        draw: (t) =>
            `<path fill="url(#facet)" d="M-8 -5 Q0 -2 8 -5 Q0 8 -8 -5"/>` +
            [-1, 1]
                .map(
                    (sign) =>
                        `<path d="M${sign * 8} -8 q${sign * 12} -5 ${sign * 11} ${10 + t * 6}" stroke="#86ffdd" fill="none" opacity="${1 - t}"/>` +
                        star(sign * 19, 2 + t * 6, 2 * Math.sin(Math.PI * t)),
                )
                .join(""),
    },
)
