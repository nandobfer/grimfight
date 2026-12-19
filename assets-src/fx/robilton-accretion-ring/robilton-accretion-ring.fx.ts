import { gravity } from "../parts/gravity.ts"
import { turn } from "../parts/arcane.ts"
export const ring = gravity("accretion-ring", 104, [
    { id: "disc", draw: () => '<path fill="url(#plasma)" d="M-50 0Q0 14 50 0Q0 25 -50 0"/>' },
    {
        id: "jets",
        draw: (t, r, p) =>
            Array.from({ length: 28 }, (_, i) => {
                const a = turn * (r() + t),
                    x = 46 * Math.cos(a),
                    y = (7 + r() * 6) * Math.sin(a)
                return `<path d="M${x} ${y}q${-9 * Math.sin(a)} ${2 * Math.cos(a)} ${-17 * Math.sin(a) - 3 * Math.cos(a)} ${4 * Math.cos(a) - Math.sin(a)}" fill="none" stroke="${i % 3 ? p.light : p.hot}" opacity="${0.45 + 0.5 * Math.sin(a)}" stroke-width="${0.45 + r()}"/>`
            }).join(""),
    },
])
ring.height = 36
