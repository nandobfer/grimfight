import { chain, halo, shards } from "../parts/silvia-chain.ts"

export const chainHook = chain("hook", 32, 30, 8, [
    halo(13),
    shards(14, 110),
    {
        id: "talons",
        draw: (t, _, p) =>
            [-1, 1]
                .map(
                    (side) => `<g transform="scale(1 ${side}) rotate(${22 * Math.min(1, t * 2) - 12} -7 0)">
        <path d="M-10 0Q-3 -12 10 -6L6 -6Q11 -3 10 0L5 -3Q-1 -6 -6 0Z" fill="url(#steel)" stroke="${p.ink}" stroke-width="1.3"/>
        <path d="M-7 -2Q-2 -9 7 -6Q-2 -6 -7 -2" fill="white"/></g>`,
                )
                .join(""),
    },
    {
        id: "gem",
        draw: (t, _, p) => `<path d="M-11 0L-3 -4 6 0 -3 4Z" fill="${p.magic}" stroke="${p.ink}"/>
        <path d="M-6 0L-2 -2 ${3 + 2 * t} 0 -2 2Z" fill="white"/>`,
    },
])
