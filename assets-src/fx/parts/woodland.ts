import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
export function woodland(web: boolean): FxRigDefinition {
    const color = web ? "#f1eeff" : "#c4e660",
        dark = web ? "#533767" : "#5a3222"
    return {
        id: web ? "silk-snare" : "wild-roots",
        width: 96,
        height: 96,
        resolution: 1,
        seed: 186,
        orientation: "radial",
        anchor: { x: 0.5, y: 0.5 },
        clip: {
            count: 16,
            fps: 17,
            loop: false,
            phases: [
                ["rise", 0],
                ["fade", 0.7],
            ],
        },
        palette: { color, dark },
        defs: () => "",
        layers: [
            {
                id: "branches",
                draw: (t, random) =>
                    Array.from(
                        { length: 8 },
                        (_, i) => `<g transform="rotate(${45 * i + (web ? 0 : random() * 12)}) scale(${Math.min(1, 0.48 + t * 2)})" opacity="${Math.min(1, ((1 - t) / 0.3) ** 2)}">
            <circle cx="0" cy="${-12 - random() * 26}" r="${0.65 + random()}" fill="${color}"/>
            ${
                web
                    ? `<path d="M0 0V-42M0 -36Q10 -23 26 -26M0 -23Q7 -14 16 -16M0 -11Q4 -6 8 -8" fill="none" stroke="${color}" stroke-width="2"/>`
                    : `<path d="M-6 -9Q5 -24 -5 -39Q10 -31 6 -12L1 1Z" fill="${dark}" stroke="${color}"/><path d="M3 -20Q17 -22 12 -32Z" fill="${color}"/>`
            }</g>`,
                    ).join(""),
            },
        ],
    }
}
