import { celestial, star, tau, violet } from "../parts/celestial.ts"

export const starFlight = celestial("star-flight", 1445, violet, [
    {
        id: "wake",
        draw: (t, random) =>
            [-1, 1]
                .map(
                    (sign) =>
                        `<path d="M0 0 Q-9 ${sign * (7 + 2 * Math.sin(t * tau))} -23 0 Q-8 ${sign * 2} 0 0" fill="url(#facet)"/>` +
                        star(-20 * t, sign * (3 + 2 * random()), 1.5 * Math.sin(t * Math.PI)),
                )
                .join(""),
    },
    { id: "core", draw: (t) => `<g transform="rotate(${180 * t})">${star(0, 0, 6)}</g>` },
])
starFlight.width = 40
starFlight.height = 26
starFlight.anchor.x = 0.65
starFlight.orientation = "right"
starFlight.clip.fps = 30
