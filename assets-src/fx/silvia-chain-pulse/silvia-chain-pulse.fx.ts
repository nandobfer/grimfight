import { chain, halo, shards } from "../parts/silvia-chain.ts"

export const chainPulse = chain("pulse", 40, 24, 8, [
    { ...halo(10), sx: 1.8, sy: 1 },
    {
        id: "wake",
        draw: (t, _, p) => `<path fill="${p.hot}" d="M-4 0Q3 -9 17 -4Q8 -5 4 -1L18 0 4 1Q8 5 17 4Q3 9 -4 0"/>
        <path d="M-9 0L0 -3 ${10 - t * 5} 0 0 3Z" fill="white"/>`,
    },
    shards(16, 65),
])
