import { svg, repeat } from "../shared/art.ts"
import { noise, leaf } from "./floor.ts"

const materials = `<defs>
<linearGradient id="ruin"><stop stop-color="#172528"/><stop offset=".28" stop-color="#87958b"/><stop offset=".52" stop-color="#566764"/><stop offset=".8" stop-color="#314544"/><stop offset="1" stop-color="#142122"/></linearGradient>
<linearGradient id="course" x2="0" y2="1"><stop stop-color="#60716b"/><stop offset=".25" stop-color="#354849"/><stop offset="1" stop-color="#111d22"/></linearGradient>
<radialGradient id="mist" cy="1" r=".8"><stop stop-color="#f6cd6d"/><stop offset=".35" stop-color="#92884a"/><stop offset=".73" stop-color="#24483b"/><stop offset="1" stop-color="#081616"/></radialGradient>
</defs>`

// Build a branch from a dark contact shadow, heartwood and tapering ridges.
function wood(path: string, width: number, grain = "13 3 7 2") {
    return `<g fill="none" stroke-linecap="round">${["#080f0e", "#362519", "#67472a", "#967143", "#c59b54"]
        .map(
            (c, i) =>
                `<path d="${path}" transform="translate(${-i * width * 0.055} ${width * (0.15 - i * 0.11)})" stroke="${c}" stroke-width="${width * [1.28, 1, 0.58, 0.21, 0.05][i]}"/>`,
        )
        .join("")}<path d="${path}" stroke="#241811" stroke-width="${width * 0.14}" stroke-dasharray="${grain}"/></g>`
}

function foliage(x: number, y: number, size: number, seed: number) {
    return `<g transform="translate(${x} ${y}) scale(${size})"><ellipse rx="19" ry="9" fill="#071a15"/>
        ${repeat(75, (i) => {
            const a = noise(seed + i) * 6.283,
                r = Math.sqrt(noise(i + seed + 91))
            const color = ["#081e1a", "#0a3226", "#16482c", "#34682f", "#749135"][Math.floor(i / 15)]
            return leaf(
                16 * r * Math.cos(a),
                8 * r * Math.sin(a) + 5 - i * 0.14,
                260 * noise(i + seed) - 92,
                0.33 + noise(i + 52) * 0.63,
                color,
            )
        })}</g>`
}

function vine(x: number, h: number) {
    return `<g transform="translate(${x} 0)"><path d="M0 0Q-4 ${h * 0.6} 1 ${h}" fill="none" stroke="#718338"/>
        ${repeat(Math.floor(h / 4), (i) => leaf(-1, i * 4, i % 2 ? 158 : 80, 0.9 - i * 0.06, i % 2 ? "#517a2d" : "#82a634"))}</g>`
}

const rootedColumn = svg(
    60,
    100,
    `${materials}
    <path d="M9 92L15 77V18L22 10 31 16 40 6 46 10V77L53 92Z" fill="url(#ruin)" stroke="#081312" stroke-width="3"/>
    ${repeat(5, (i) => `<path d="M${18 + i * 6} 20v55" stroke="#132221" stroke-width="3"/><path d="M${20 + i * 6} 20v55" stroke="#8b9981" opacity=".6"/>`)}
    <path d="M7 79L15 73H45L53 79V89H7Z" fill="url(#course)" stroke="#131e1a" stroke-width="2"/>
    <path d="M8 79H52M15 37L24 40 29 35 43 37" fill="none" stroke="#9aab8e"/>
    ${wood("M4 94Q26 83 14 62C3 42 52 48 39 13", 8)}
    ${wood("M54 93C41 78 56 62 28 57Q7 53 11 40", 5)}
    ${wood("M17 65Q32 70 30 90", 3)}${foliage(28, 14, 0.91, 9)}${vine(18, 31)}${foliage(44, 74, 0.58, 6)}`,
)

function trunk(right: boolean) {
    const bend = right ? 38 : 24
    return `<g transform="${right ? "translate(178 0) scale(-1 1)" : ""}">
        ${wood(`M17 70C71 64 ${bend} 20 68 14Q81 12 90 9`, 18)}
        ${wood(`M7 71C66 57 8 39 61 18L86 12`, 7)}
        ${wood("M47 44Q29 37 24 12M44 54Q53 62 68 62", 5)}
        ${wood("M34 61Q53 54 52 74M36 63Q24 57 12 60M51 32Q68 28 71 17", 3)}
        <path d="M31 64Q58 53 46 39T71 17M40 55Q49 42 41 39" fill="none" stroke="#25180f" stroke-width="2"/>
        ${vine(29, 40)}${foliage(22, 14, 1, 5)}${foliage(36, 7, 0.84, bend)}${foliage(29, 64, 0.6, 3)}</g>`
}

const forestArch = svg(
    178,
    77,
    `${materials}
    <path d="M58 72V36Q89 -6 120 36V72Z" fill="url(#mist)"/>
    <path d="M69 68V34L82 65 79 37 85 63 102 35 98 60 110 39V69Z" fill="#142d27" opacity=".69"/>
    ${repeat(8, (i) => `<rect x="${i % 2 ? 105 : 60}" y="${33 + Math.floor(i / 2) * 8}" width="13" height="8" fill="url(#ruin)" stroke="#081515"/>`)}
    ${repeat(3, (i) => `<path d="M${66 - i * 5} ${62 + i * 5}h${46 + i * 10}l5 5h-${56 + i * 10}Z" fill="url(#course)" stroke="#101a19"/><path d="M${70 - i * 5} ${63 + i * 5}h${38 + i * 10}" stroke="#be9b5b"/>`)}
    ${trunk(false)}${trunk(true)}
    ${wood("M42 34C51 10 78 7 94 9S128 13 136 35", 12)}
    ${wood("M49 23Q64 21 83 10T122 18", 4)}
    ${repeat(11, (i) => (i === 7 ? "" : `<g transform="translate(89 42) rotate(${(i - 5) * 17}) translate(0 ${i === 6 ? 4 : 0})"><path d="M-4 -30H4L2 -16H-2Z" fill="url(#ruin)" stroke="#131d16"/><path d="M-3 -28L-2 -19" stroke="#e8c580"/></g>`))}
    <path d="M89 15L95 21 89 29 83 21Z" fill="#674521" stroke="#d7ac57"/><path d="M89 18L92 21 89 26 86 21Z" fill="#ffda75"/>`,
)

const hangingVines = svg(
    87,
    37,
    `${wood("M0 2Q47 32 87 1", 3)}${repeat(9, (i) => vine(5 + i * 9, 13 + noise(i) * 23))}${foliage(37, 2, 1, 9)}`,
)

// Straight ends keep both roots aligned even when the rig stretches a corner differently.
function southRoots(i: number) {
    const peak = [42, 33, 39, 35][i]
    const x = 33 + 10 * i
    return `${wood(`M-6 48H7C25 48 ${x - 15} ${peak} ${x} ${peak}S75 48 93 48H106`, 10, "none")}
        ${wood(`M-6 58H7C31 58 36 ${68 - i * 6} 57 51S76 58 93 58H106`, 4, "none")}
        ${wood(`M${x} ${peak}Q${x + 9} ${peak + 2} ${x + 19} 28`, 3)}${foliage(63, 54, 0.55, i)}`
}

function wall(side: string, i: number) {
    const top = side.startsWith("n"),
        bottom = side.startsWith("s"),
        corner = side.length === 2
    const left = side.endsWith("w")
    const seed = i * 31 + side.charCodeAt(0)
    const blocks = repeat(5, (j) =>
        repeat(
            3,
            (k) => `<g transform="translate(${k * 52 - (j % 2) * 26} ${j * 20})">
        <path d="M0 2L4 0H49L52 3V18L49 20H2L0 17Z" fill="url(#course)" stroke="#091514" stroke-width="2"/>
        <path d="M2 4L5 2H48L37 4Z" fill="#859487"/><path d="M${9 + noise(seed + j + k) * 30} 0l-3 6 5 3 -2 6" stroke="#142121" fill="none"/></g>`,
        ),
    )
    const edge =
        top || bottom
            ? `<g transform="translate(0 ${top ? 78 : 0})"><rect width="100" height="22" fill="url(#course)"/><path d="M0 3H100M0 16H100" stroke="#7d886c"/><path d="M0 20H100" stroke="#091211" stroke-width="4"/></g>`
            : ""
    const branches =
        bottom ? "" : top
            ? `${wood(`M-6 53C22 52 ${40 + i * 12} 83 106 53`, 9)}
                <path d="M0 47Q36 56 48 32Q38 52 24 55L0 58ZM52 50Q64 57 75 28L69 46 88 40 70 49 63 60Z" fill="#593b21" stroke="#221c14"/>
                ${wood("M-6 53C46 82 51 20 106 53", 3)}${foliage(63, 51, 0.64, seed)}`
            : `${wood(`M35 -6Q${105 - i * 16} 40 35 106`, 14)}${wood("M32 -7Q12 38 65 57T71 104", 6)}`
    return svg(
        80,
        80,
        `${materials}<g transform="scale(.8)"><rect width="100" height="100" fill="#081515"/>${blocks}${edge}
        <g transform="${left ? "translate(100 0) scale(-1 1)" : ""}">${branches}
        ${corner ? wood(`${bottom ? "M25 50" : "M-4 54"}C66 67 18 3 47 108M37 69Q75 55 81 13`, 14) : ""}
        ${top ? repeat(5, (j) => vine(j * 21 + 7, 25 + noise(seed + j) * 44)) : ""}
        ${repeat(5, (j) => foliage(top || bottom ? j * 24 : 72 + noise(seed + j) * 20, top ? 12 + noise(seed + j) * 16 : bottom ? 66 + noise(seed + j) * 24 : j * 24, 1 + noise(seed - j) * 0.8, seed + j))}
        ${foliage(25 + noise(seed) * 48, top ? 65 : 42, 0.78, seed)}
        ${bottom ? southRoots(i) : ""}
        ${top ? repeat(3, (j) => vine(8 + noise(seed + j) * 80, 38 + noise(seed - j) * 41)) : ""}</g></g>`,
    )
}

export function architecture() {
    const pieces: Record<string, Buffer> = { forestArch, rootedColumn, hangingVines }
    for (const side of ["n", "s", "e", "w"]) for (let i = 0; i < 4; i++) pieces[side + i] = wall(side, i)
    for (const corner of ["nw", "ne", "sw", "se"]) pieces[corner] = wall(corner, 0)
    return pieces
}
