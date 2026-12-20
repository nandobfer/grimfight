import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"

const pulse = (t: number) => 0.5 + 0.5 * Math.cos(t * Math.PI * 2)
function star(x: number, y: number, r: number) {
    return `<path fill="#fffef0" transform="translate(${x} ${y}) scale(${r})" d="M0 -1L.18 -.16 1 0 .18 .16 0 1 -.18 .16 -1 0 -.18 -.16Z"/>`
}

export function lootRig(kind: "pile" | "gold" | "silver"): FxRigDefinition {
    const pile = kind === "pile",
        silver = kind === "silver"
    const color = silver ? "#b5e3ff" : "#ffad17",
        core = silver ? "#f5ffff" : "#fff58c"
    const height = pile ? 56 : silver ? 136 : 168
    const length = height - 28
    return {
        id: pile ? "adventure-gold-pile" : `adventure-loot-beam-${kind}`,
        width: 72,
        height,
        resolution: 1,
        seed: 202,
        orientation: "radial",
        anchor: { x: 0.5, y: (height - 20) / height },
        clip: { count: 24, fps: 16, loop: true, phases: [["shine", 0]] },
        palette: { color, core },
        defs: () => `<radialGradient id="pool"><stop stop-color="${core}"/><stop offset=".45" stop-color="${color}" stop-opacity=".6"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>
        <linearGradient id="shaft" x2="0" y2="1"><stop stop-color="${color}" stop-opacity="0"/><stop offset=".65" stop-color="${color}"/><stop offset="1" stop-color="${core}"/></linearGradient>`,
        layers: [
            { id: "pool", draw: (t) => `<ellipse cy="3" rx="${28 + 5 * pulse(t)}" ry="13" fill="url(#pool)"/>` },
            {
                id: "treasure",
                draw: (t, random) => {
                    const phase = random()
                    if (pile)
                        return (
                            [
                                [-4, -3, 5],
                                [8, 0, 3],
                                [-12, 5, 2],
                                [0, 8, 2],
                                [12, 7, 1],
                            ]
                                .map(([x, y, n]) =>
                                    Array.from(
                                        { length: n },
                                        (_, i) => `<g transform="translate(${x} ${y - i * 3})" shape-rendering="crispEdges">
                    <path fill="#a54b08" stroke="#562109" d="M-7 -1H7V2L4 4H-4L-7 2Z"/><path stroke="#ffbc20" stroke-width="2" d="M-5 2H-1M1 2H3"/>
                    <ellipse cy="-1" rx="7" ry="3" fill="#ffcb23" stroke="#fff188"/><ellipse cy="-1" rx="4" ry="1.6" fill="#e28909"/><path stroke="#fffbd0" d="M-5 -2H-2"/></g>`,
                                    ).join(""),
                                )
                                .join("") +
                            [
                                [-9, -17],
                                [10, -7],
                                [-1, 4],
                            ]
                                .map(([x, y], i) => star(x, y, 8 * pulse(t + phase + i / 3) ** 10))
                                .join("")
                        )
                    const width = (silver ? 1.7 : 2.8) + pulse(t) * 0.6
                    const shaft = [7, 4, 2, 1]
                        .map(
                            (k, i) =>
                                `<path fill="url(#shaft)" opacity="${[0.09, 0.18, 0.35, 0.95][i]}" d="M${-width * k} -${length}H${width * k}L${width * k * 0.58} 2H${-width * k * 0.58}Z"/>`,
                        )
                        .join("")
                    return (
                        shaft +
                        Array.from({ length: 16 }, (_, i) => {
                            const age = (i * 0.618 + t + phase) % 1,
                                x = Math.sin(i * 41 + age * 3) * 16
                            return star(x, -age * length, (i % 4 === 0 ? 4 : 2) * Math.sin(Math.PI * age))
                        }).join("")
                    )
                },
            },
        ],
    }
}
