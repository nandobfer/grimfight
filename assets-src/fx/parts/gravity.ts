import { emit, type FxRigDefinition, type FxLayer } from "../../../scripts/fx-rig/compose.ts"
import { turn } from "./arcane.ts"

export function gravity(name: string, size: number, layers: FxLayer[], count = 16, loop = true): FxRigDefinition {
    return {
        id: `robilton-${name}`,
        width: size,
        height: size,
        seed: 145,
        resolution: size <= 56 ? 2 : 1,
        orientation: "radial",
        anchor: { x: 0.5, y: 0.5 },
        clip: { count, fps: 24, loop, phases: [["flow", 0]] },
        palette: { ink: "#060116", rim: "#a265ff", light: "#fffaff", hot: "#ff5de2" },
        defs: (
            p,
        ) => `<radialGradient id="bloom"><stop stop-color="${p.light}"/><stop offset=".28" stop-color="${p.hot}" stop-opacity=".88"/><stop offset=".62" stop-color="#7826ff" stop-opacity=".62"/><stop offset="1" stop-color="#4514eb" stop-opacity="0"/></radialGradient>
 <linearGradient id="plasma"><stop stop-color="#5712f7" stop-opacity="0"/><stop offset=".17" stop-color="${p.rim}"/><stop offset=".42" stop-color="${p.hot}"/><stop offset=".58" stop-color="white"/><stop offset=".8" stop-color="#b495ff"/><stop offset="1" stop-color="#7b14ff" stop-opacity="0"/></linearGradient>
 <radialGradient id="lens"><stop stop-color="#02000b"/><stop offset=".81" stop-color="${p.ink}"/><stop offset=".94" stop-color="#421484"/><stop offset="1" stop-color="#f6beff"/></radialGradient>`,
        layers,
    }
}

export function singularity(r: number): FxLayer {
    return {
        id: "horizon",
        draw: (t, _, p) =>
            `<g transform="rotate(${360 * t})"><circle r="${r}" fill="url(#lens)" stroke="${p.light}" stroke-width="${r * 0.07}"/><path transform="scale(${r})" d="M-1 0A1 1 0 0 1 .85 -.53Q-.33 -1.61 -1 0M1 0A1 1 0 0 1 -.85 .53Q.33 1.44 1 0" fill="${p.hot}"/></g>`,
    }
}

export function infall(radius: number, count: number): FxLayer {
    return {
        id: "infall",
        draw: (t, r, p) =>
            emit(
                { count, life: 1, spread: 1, cycles: 1 },
                t,
                r,
                (age, a, b, i) =>
                    `<path transform="rotate(${360 * a + age * age * 240}) translate(${radius * (1 - age * 0.83)} 0) rotate(${100 + 40 * (1 - age)}) scale(${(0.5 + b) * Math.sin(age * Math.PI)})" d="M-4 0 Q1 -1.6 2 0 Q1 1.6 -4 0" fill="${i % 3 ? p.light : p.hot}"/>`,
            ),
    }
}

// Tapered ribbons spiral from the frayed edge into the lens.
export function ribbons(t: number, arms: number, radius: number) {
    return Array.from({ length: arms }, (_, i) => {
        const angle = (turn * i) / arms + 0.09 * Math.sin(turn * t + i)
        const point = (u: number, side: number) => {
            const a = angle + u * 3.6 + 0.08 * Math.sin(4 * u + angle * 2),
                r = radius * (1 - 0.86 * u) * (1 - 0.08 * (i % 3)) + side * Math.sin(Math.PI * u) * radius * 0.045
            return `${Math.cos(a) * r},${Math.sin(a) * r}`
        }
        const path = Array.from({ length: 62 }, (_, k) => point((k <= 30 ? k : 61 - k) / 30, k <= 30 ? 1 : -1)).join(" ")
        return `<polygon points="${path}" fill="url(#plasma)" opacity="${i % 2 ? 0.85 : 0.5}"/>`
    }).join("")
}
