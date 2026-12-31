import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
const silver = "#ebffff",
    blue = "#72caff"
function stars(t: number, n: number, r: number) {
    return Array.from(
        { length: n },
        (_, i) =>
            `<path transform="rotate(${(360 * i) / n + t * 360}) translate(${r} 0)" fill="white" d="M0-3L.8-.8 3 0 .8.8 0 3-.8.8-3 0-.8-.8Z"/>`,
    ).join("")
}
function draw(key: string, t: number, random: () => number) {
    const pulse = Math.sin(2 * Math.PI * t)
    const phase = t + random()
    const glint = (span: number) => `<g transform="translate(${span * Math.sin(phase * 2 * Math.PI)} 0)">${stars(phase, 2, 1.4)}</g>`
    switch (key) {
        case "trail":
            return `<path fill="${blue}" opacity=".65" d="M-18 0L18 -3V3Z"/><path fill="${silver}" d="M-18 0L18 -1V1Z"/>` + glint(11)
        case "eclipse":
            return `<path fill="${blue}" opacity=".36" d="M0-47A47 47 0 0 1 0 47Z"/><path fill="${silver}" d="M0-47A47 47 0 0 1 0 47 Q${72 + 10 * pulse} 0 0-47"/><g transform="translate(24 0)">${stars(phase, 9, 18)}</g>`
        case "shield":
            return (
                `<circle r="${40 + pulse}" fill="#548cff" fill-opacity=".14" stroke="${blue}"/><circle r="37" stroke="white" stroke-dasharray="2 8" fill="none"/>` +
                Array.from(
                    { length: 6 },
                    (_, i) =>
                        `<path transform="rotate(${60 * i + phase * 360}) translate(31)" fill="${silver}" d="M0-5A5 5 0 0 1 0 5Q6 0 0-5"/>`,
                ).join("")
            )
        case "blessing":
            return `<ellipse rx="36" ry="10" cy="33" fill="#648fff" opacity=".6" stroke="white"/><path fill="${blue}" opacity=".46" d="M-10-48H10L24 34H-24Z"/><g transform="translate(0 ${25 - t * 50})">${stars(phase, 12, 19)}</g>`
        case "impact":
            return stars(phase, 9, 6 + t * (34 + random() * 4)) + `<circle stroke="${silver}" r="${4 + t * 30}" fill="none"/>`
        case "orb":
            return `<circle r="10" fill="${blue}" stroke="white"/><circle r="6" fill="white"/>` + stars(phase, 4, 12)
        default:
            return `<path fill="${key === "arrow" ? "#b2bad7" : "#65bfff"}" stroke="white" d="M-14 -4L-6 -1H1L-2 -5L14 0L-2 5L1 1H-6L-14 4L-10 0Z"/><path stroke="white" d="M-11 0H9"/>${key === "arrow" ? glint(8) : stars(phase, 3, 9)}`
    }
}
export function lunar(key: string): FxRigDefinition {
    const shot = ["arrow", "orb", "arcane"].includes(key),
        loop = shot || key === "shield",
        size = shot || key === "trail" ? 40 : 104
    return {
        id: "luna-" + key,
        width: size,
        height: size,
        resolution: 2,
        anchor: { x: 0.5, y: 0.5 },
        orientation: shot || key === "trail" || key === "eclipse" ? "right" : "radial",
        seed: 265,
        palette: { silver, blue },
        defs: () => "",
        clip: { count: 10, fps: loop ? 12 : 24, loop, phases: [["light", 0]] },
        layers: [
            {
                id: "moon",
                opacity: loop
                    ? 1
                    : [
                          [0, 0.72],
                          [0.3, 1],
                          [0.9, 0.04],
                          [1, 0],
                      ],
                draw: (t, random) => draw(key, t, random),
            },
        ],
    }
}
