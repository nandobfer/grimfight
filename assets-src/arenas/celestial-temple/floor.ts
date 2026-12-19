import { repeat, svg } from "../shared/art.ts"

// Deterministic mineral flecks and veins in slab coordinates, clipped by the caller.
export function marbleGrain(seed: number, size: number) {
    const noise = (n: number) => Math.abs(Math.sin(n * 37.137 + seed) * 7931) % 1
    return repeat(220, (i) => {
        const x = 1 + noise(i) * (size - 1),
            y = 1 + noise(i + 283) * (size - 1),
            dx = (noise(i + 617) - 0.5) * 3.2,
            dy = (noise(i + 881) - 0.5) * 0.7,
            bright = i % 4 === 0
        return `<path d="M${x.toFixed(2)} ${y.toFixed(2)}l${dx.toFixed(2)} ${dy.toFixed(2)}" stroke="${bright ? "#d9e7f1" : "#17283d"}" stroke-width="${bright ? 0.45 : 0.55}" opacity="${(bright ? 0.16 : 0.18) + noise(i + 997) * 0.1}"/>`
    })
}

const slabPalettes = [
    { top: "#92a9c0", mid: "#607a96", bottom: "#354961" },
    { top: "#899fb9", mid: "#596f8c", bottom: "#30425b" },
    { top: "#9aaebb", mid: "#6d8395", bottom: "#3b4e63" },
    { top: "#8499b3", mid: "#536987", bottom: "#2d3e58" },
]

export function stone(i: number) {
    const p = slabPalettes[i % 4],
        a = (i * 7) % 5,
        b = (i * 11) % 5,
        bevel = a === 0 ? 3.5 : a < 3 ? 2 : 1.25,
        shape = `M${1 + (i % 2) * 0.4} ${bevel + 1}L${bevel + 1} 1H${63 - b * 0.35}L63 ${bevel + 0.6}V${63 - a * 0.3}L${62.2 - (i % 3) * 0.3} 63H${1.25 + 0.3 * (i % 3)}Z`,
        tilt = -18 + ((i * 47) % 96),
        vein = (k: number) => {
            const y = 12 + ((i * 13 + k * 23) % 38)
            return `<path d="M2 ${y}Q${12 + ((i + k * 5) % 14)} ${y - 7 + k * 2} ${25 + ((i * 5 + k) % 9)} ${y + 1}T${49 + ((i + k) % 7)} ${y - 3 + k}T64 ${y + (k % 2 ? 4 : -3)}" fill="none" stroke="${k % 2 ? "#dbe9f3" : "#e2edf4"}" stroke-width="${0.55 + (i % 3) * 0.18}" opacity="${k % 2 ? 0.14 : 0.2}"/>`
        },
        gold =
            i % 3 === 0
                ? `<g transform="translate(${17 + ((i * 9) % 28)} ${27 + ((i * 5) % 17)}) rotate(${tilt})" fill="none" stroke="#e2bf72" stroke-width=".65" opacity=".62"><path d="M-9 0L0 -3.4 9 0 0 3.4Z"/><path d="M-4.5 0H4.5"/><circle r="1" fill="#ffe7a3" stroke="none"/></g><path d="M${45 + (i % 5)} ${9 + (i % 7)}l4 1.6" stroke="#d7b467" stroke-width=".8" opacity=".48"/>`
                : i % 3 === 1
                  ? `<g transform="translate(${42 + ((i * 3) % 11)} ${41 + ((i * 7) % 10)}) rotate(${tilt})" fill="none" stroke="#d5b063" stroke-width=".55" opacity=".4"><path d="M-7 0H7M-3 -2V2M3 -2V2"/></g>`
                  : ""
    return svg(
        64,
        64,
        `<defs>
 <linearGradient id="slab" x2="${0.15 + (i % 3) * 0.35}" y2="1"><stop stop-color="${p.top}"/><stop offset=".52" stop-color="${p.mid}"/><stop offset="1" stop-color="${p.bottom}"/></linearGradient>
 <clipPath id="cut"><path d="${shape}"/></clipPath>
 </defs>
 <path d="M0 0H64V64H0Z" fill="#111b29"/>
 <path d="${shape}" fill="url(#slab)"/>
 <path d="${shape}" fill="none" stroke="#162438" stroke-width=".55" opacity=".8"/>
 <path d="M${bevel + 2} ${bevel + 1.4}H${57 - b * 0.5}L${62.4} ${bevel + 3}" fill="none" stroke="#d4e5f2" stroke-width=".7" opacity=".38"/>
 <path d="M${1.6 + bevel} 58.5V${bevel + 3}H${60}" fill="none" stroke="#c2d5e6" stroke-width=".45" opacity=".25"/>
 <g clip-path="url(#cut)">
     <g transform="rotate(${tilt} 32 32)">${vein(0)}${vein(1)}${vein(2)}</g>
     ${marbleGrain(i * 3 + 17, 64)}
     ${gold}
     ${i % 4 === 1 ? `<path d="M10 55L22 46M36 19l8 -4" stroke="#dbe7f0" opacity=".18" stroke-width=".9" fill="none"/>` : ""}
     <path d="M2 1H62M1 2V62" stroke="#dce8f0" opacity=".23" stroke-width=".7"/>
     <path d="M3 62H62M63 61V3" stroke="#0a1524" opacity=".55" stroke-width="1.1"/>
 </g>`,
    )
}

export const wear = svg(
    64,
    64,
    `<g opacity=".5">
    <g transform="rotate(-17 32 32)">${marbleGrain(73, 64)}</g>
    <path d="M8 29Q17 22 27 28T49 23M13 44Q24 38 33 43T57 40" fill="none" stroke="#e5edf2" stroke-width="1.1" opacity=".19"/>
    <path d="M14 17L18 19M44 51l4 -3M28 55l3 1" stroke="#132134" stroke-width="1" opacity=".52"/>
    <path d="M6 51l10 -5 3 2 6 -4 12 1 6 -2" fill="none" stroke="#a9bfd0" stroke-width=".7" opacity=".3"/>
 </g>`,
)

const crackShapes = [
    "M4 18L12 23 17 19 25 27 31 23 38 31 43 35 51 34 61 43M25 27L21 35 25 41M38 31L43 25 49 22M43 35L41 44",
    "M6 49L13 42 18 44 24 36 33 34 38 26 49 22 58 12M24 36L20 29 22 22M38 26L45 33 51 35M33 34L34 43",
    "M5 22L14 27 19 35 27 37 35 45 47 44 56 52M19 35L14 39 10 39M35 45L34 54M47 44L52 40 59 39",
    "M10 8L16 19 14 27 22 34 29 33 35 43 37 55 44 61M22 34L31 39 33 47M35 43L44 38 53 39 60 32",
]

export const crack = (i: number) =>
    svg(
        64,
        64,
        `<defs><clipPath id="edge"><rect x="1" y="1" width="62" height="62"/></clipPath></defs>
 <g clip-path="url(#edge)" fill="none" stroke-linejoin="round" stroke-linecap="round">
   <path d="${crackShapes[i % crackShapes.length]}" stroke="#0c1726" stroke-width="${1.15 + (i % 2) * 0.35}" opacity=".93"/>
   <g transform="translate(.7 -.55)"><path d="${crackShapes[i % crackShapes.length]}" stroke="#d8e6ef" stroke-width=".58" opacity=".5"/></g>
   <path d="M${17 + i * 11} ${19 + (i % 2) * 12}l3 2.2 2 -1.7" stroke="#f1f6f8" stroke-width=".5" opacity=".35"/>
 </g>`,
    )
