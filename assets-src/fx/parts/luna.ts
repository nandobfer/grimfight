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
const eclipseMaterials = `
<radialGradient id="veil" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="47">
<stop offset=".12" stop-color="#5528cf" stop-opacity="0"/><stop offset=".74" stop-color="#4270ff" stop-opacity=".22"/>
<stop offset=".92" stop-color="#28deff" stop-opacity=".84"/><stop offset="1" stop-color="#bfffff"/></radialGradient>
<linearGradient id="blade" x2="0" y2="1">
<stop stop-color="#efffff"/><stop offset=".28" stop-color="#68aaff"/><stop offset=".5" stop-color="#eaffff"/>
<stop offset=".72" stop-color="#68aaff"/><stop offset="1" stop-color="#efffff"/></linearGradient>
<radialGradient id="flare"><stop stop-color="white"/><stop offset=".28" stop-color="#abffff" stop-opacity=".94"/>
<stop offset="1" stop-color="#668aff" stop-opacity="0"/></radialGradient>`

function eclipse(t: number, random: () => number) {
    const sweep = 1 - (1 - Math.min(1, t / 0.68)) ** 2
    const width = 6 + 6 * Math.sin(Math.PI * Math.min(1, t / 0.64))
    let svg = `<path fill="url(#veil)" d="M0 -47A47 47 0 0 1 0 47C36 41 0 28 0 0S36 -41 0 -47"/>
        <path fill="url(#blade)" d="M0 -47A47 47 0 0 1 0 47C${62 - width} 46 ${62 - width} -46 0 -47"/>
        <path fill="white" d="M0 -47A47 47 0 0 1 0 47A44.8 47 0 0 0 0 -47"/>`
    for (const sign of [-1, 1]) {
        const angle = sign * 80 * sweep
        svg += `<g transform="scale(1 ${sign})">
            <path fill="#975aff" opacity=".6" d="M1 43Q${53 - 14 * t} 36 39 -8Q45 29 1 43"/>
            <path fill="#adffff" d="M2 41Q${51 - 10 * t} 33 37 -6Q41 28 2 41"/>
            <path fill="#80cfff" d="M6 35Q33 27 32 4Q36 26 6 35"/>
            </g><g transform="rotate(${angle}) translate(43)">
            <circle r="8" fill="url(#flare)"/>
            <path fill="white" d="M-10 0L-1 -1 0 -6 1 -1 4 0 1 1 0 6 -1 1Z"/></g>`
        for (let i = 0; i < 19; i++) {
            const phase = random(),
                r = 42 - 20 * random() - t * 7
            const a = sign * (7 + phase * 52 + sweep * 21)
            const size = (0.4 + random()) * (1 - t ** 2)
            svg += `<g transform="rotate(${a}) translate(${r}) scale(${size} ${sign * size})" opacity="${0.44 + random() * 0.56}">
                ${
                    i % 4 === 0
                        ? `<path fill="white" d="M0 -3L.5 -.5 3 0 .5 .5 0 3-.5 .5-3 0-.5 -.5Z"/>`
                        : `<path fill="${i % 2 ? silver : blue}" d="M0 1L-.8 -1 -1 -6 .6 -1Z"/>`
                }</g>`
        }
    }
    return svg
}
function draw(key: string, t: number, random: () => number) {
    const pulse = Math.sin(2 * Math.PI * t)
    const phase = t + random()
    const glint = (span: number) => `<g transform="translate(${span * Math.sin(phase * 2 * Math.PI)} 0)">${stars(phase, 2, 1.4)}</g>`
    switch (key) {
        case "trail":
            return `<path fill="${blue}" opacity=".65" d="M-18 0L18 -3V3Z"/><path fill="${silver}" d="M-18 0L18 -1V1Z"/>` + glint(11)
        case "eclipse":
            return eclipse(t, random)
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
        defs: () => (key === "eclipse" ? eclipseMaterials : ""),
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
