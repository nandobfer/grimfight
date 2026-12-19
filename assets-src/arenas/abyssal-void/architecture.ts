import { repeat, svg } from "../shared/art.ts"
import { stream } from "./floor.ts"

export const light = `<defs>
<radialGradient id="aura"><stop stop-color="#ffdbff"/><stop offset=".12" stop-color="#cd67ff"/><stop offset=".4" stop-color="#8822ff" stop-opacity=".75"/><stop offset="1" stop-color="#592dff" stop-opacity="0"/></radialGradient>
<linearGradient id="cliff" x2=".12" y2="1"><stop stop-color="#444479"/><stop offset=".25" stop-color="#1e183c"/><stop offset="1" stop-color="#030419"/></linearGradient>
<linearGradient id="rim"><stop stop-color="#161532"/><stop offset=".6" stop-color="#35355c"/><stop offset="1" stop-color="#8577d8"/></linearGradient></defs>`

function sky(seed: number, width: number, height: number) {
    const r = stream(seed * 27331 + 69)
    return `${light}<rect width="100%" height="100%" fill="#040615"/>
    <ellipse cx="48" cy="47" rx="47" ry="45" fill="url(#aura)" opacity=".17"/>
    ${repeat(135, (j) => {
        const inset = j % 33 ? 2 : 4
        const x = inset + r() * (width - 2 * inset),
            y = inset + r() * (height - 2 * inset)
        return `<g transform="translate(${x} ${y})" opacity="${0.25 + r() * 0.75}"><circle r="${0.18 + r() * 0.57}" fill="#c0d8ff"/>${j % 33 ? "" : '<path d="M0 -3L.5 -.5 3 0 .5 .5 0 3 -.5 .5 -3 0 -.5 -.5Z" fill="#d6eaff"/>'}</g>`
    })}`
}

// Faceted rock with a lit fracture plane and a tapering underside.
function shard(x: number, y: number, w: number, h: number, angle: number) {
    return `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${w / 20} ${h / 40})">
    <path d="M-10 5L-5 1 5 0 10 4 8 30 4 31 0 40 -5 33 -8 34Z" fill="url(#cliff)" stroke="#05061b"/>
    <path d="M-10 5L-5 1 5 0 10 4 3 8Z" fill="#747bc4"/><path d="M-10 5L3 8 1 29 -5 33Z" fill="url(#rim)"/>
    <path d="M10 4L8 30 4 31 0 40 3 8Z" fill="#0f102a"/><path d="M-9 6L3 8 10 4 8 26M-6 19L-1 21 -3 23 2 24" stroke="#bb8aff" fill="none"/>
    <path d="M-5 12L-2 14 -4 17Z" fill="#fbbeff"/></g>`
}

function ledge(i: number) {
    const r = stream(31899 * i + 79)
    return (
        repeat(3, (j) => {
            const tip = 29 + r() * 25,
                split = 8 + r() * 15
            return `<g transform="translate(${j * 32} 0)"><path d="M0 0H33V24L28 ${tip - 7} 24 ${tip} 7 ${tip - 3} 0 23Z" fill="url(#cliff)"/>
        <path d="M0 10L${split} 14 8 ${tip - 5} 0 23Z" fill="#10112e"/><path d="M${split} 14L31 10 27 ${tip - 9} 23 ${tip - 4}Z" fill="url(#rim)" opacity=".64"/>
        <path d="M0 0H32V10L${split} 14 0 10Z" fill="#343757" stroke="#171934"/><path d="M0 10L${split} 14 32 10M${split} 15l-5 5 2 4 -6 5" fill="none" stroke="#aa79fb"/></g>`
        }) + '<path d="M0 1H96" stroke="#868fcf" stroke-width="2"/>'
    )
}

const rift = `<ellipse cx="89" cy="39" rx="72" ry="37" fill="url(#aura)"/>
<path d="M94 5Q93 18 102 27L100 33Q109 46 92 58L83 71 80 54Q67 43 78 29L77 25Z" fill="#0d0629" stroke="#ffcaff" stroke-width="2.5"/>
<path d="M94 11Q75 39 87 59Q86 45 97 33L90 35Z" fill="url(#aura)"/><path d="M78 24L89 9M102 49L92 61" stroke="white" stroke-width="2"/>`

function ring() {
    return (
        light +
        rift +
        repeat(15, (i) => {
            if (i === 4 || i === 10) return ""
            const t = (i * Math.PI * 2) / 15
            return shard(89 + Math.cos(t) * 52, 38 + Math.sin(t) * 23, 12 + (i % 3) * 2, 9 + (i % 4) * 2, (t * 180) / Math.PI - 90)
        }) +
        shard(27, 9, 18, 49, -15) +
        shard(153, 14, 21, 45, 19)
    )
}

const timerShade = `<defs><radialGradient id="shade"><stop stop-color="#040615" stop-opacity=".94"/>
    <stop offset=".45" stop-color="#040615" stop-opacity=".8"/><stop offset="1" stop-color="#040615" stop-opacity="0"/>
    </radialGradient></defs><ellipse cx="48" cy="26" rx="47" ry="45" fill="url(#shade)"/>`

// One span, clipped at the shared edge of the corner and the first south segment.
const tavernBridge = `<path d="M76 77L142 8 172 7V68L161 76C153 31 121 53 107 94L103 98 82 94Z" fill="url(#cliff)" stroke="#10112a" stroke-width="3"/>
    <path d="M104 96C121 46 158 23 166 74" stroke="#a79dd4" stroke-width="9" fill="none"/>
    <path d="M110 64L120 76M125 49L134 63M144 40L146 57M164 44L154 58" stroke="#383460" stroke-width="3"/>
    <path d="M76 78L139 2H171L103 83Z" fill="#686996" stroke="#c9baff" stroke-width="3"/>
    <path d="M90 64L114 69M101 51L125 56M112 38L136 43M123 25L147 30M134 12L158 17" stroke="#262449" stroke-width="3"/>
    <path d="M82 74L140 4M104 78L167 4" stroke="#ebd4ac" stroke-width="3"/>
    <path d="M93 74H108V94L99 100 93 96ZM159 8H175V67L167 76 160 71Z" fill="url(#rim)" stroke="#bda7ff" stroke-width="2"/>
    <path d="M160 29H175M160 44H175M160 59H175" stroke="#352c61" stroke-width="3"/>
    <path d="M91 73H110V80H91ZM157 6H177V13H157Z" fill="#ffce83" stroke="#663f52"/>`

export function architecture() {
    const pieces: Record<string, Buffer> = {
        shatteredRing: svg(178, 77, ring()),
        floatingMonolith: svg(60, 100, light + shard(32, 19, 24, 57, 8) + shard(14, 8, 9, 12, -24) + shard(41, 71, 11, 14, 22)),
        orbitingShards: svg(87, 37, light + shard(18, 18, 9, 14, 30) + shard(44, 11, 13, 18, -32) + shard(70, 6, 10, 12, 12)),
        starfield: svg(
            24,
            96,
            '<ellipse cx="12" cy="48" rx="11" ry="44" fill="#4637ad" opacity=".12"/>' +
                repeat(8, (i) => `<circle cx="${3 + ((i * 13) % 18)}" cy="${6 + 12 * i}" r=".65" fill="#9e95fa"/>`),
        ),
    }
    for (let i = 0; i < 4; i++) {
        const debris = shard(27 + i * 10, 65, 12, 18, 24) + shard(84 - i * 16, 85, 7, 11, -28)
        const span = i === 0 ? `<g transform="translate(-97 0)">${tavernBridge}</g>` : debris
        pieces["s" + i] = svg(96, 115, sky(i, 96, 115) + ledge(i) + span)
        pieces["n" + i] = svg(
            96,
            93,
            sky(i + 4, 96, 93) +
                (i === 0 ? timerShade : shard(22, 40, 9, 16, 23)) +
                `<g transform="translate(0 93) scale(1 -.45)">${ledge(i)}</g>`,
        )
        for (const side of ["w", "e"]) {
            pieces[side + i] = svg(
                97,
                96,
                sky(i + 8, 97, 96) +
                    `<g transform="${side === "w" ? "translate(97 0) rotate(90)" : "translate(0 96) rotate(-90)"} scale(1 .39)">${ledge(i)}</g>` +
                    shard(side === "w" ? 10 : 86, 20 + i * 13, 9, 14, 16),
            )
        }
    }
    const bridge = `<path d="M58 45Q72 1 98 1V40Q81 16 71 54Z" fill="url(#rim)" stroke="#b099fe" stroke-width="2"/>
        <path d="M64 40Q79 4 97 9M78 9L85 26M89 4L94 29" stroke="#686b9d" stroke-width="3" fill="none"/>`
    pieces.sw = svg(97, 115, sky(12, 97, 115) + tavernBridge + shard(50, 81, 43, 33, 0))
    pieces.se = svg(97, 115, sky(13, 97, 115) + `<g transform="translate(97 0) scale(-1 1)">${bridge}</g>` + shard(47, 83, 51, 31, 0))
    pieces.nw = svg(97, 93, sky(14, 97, 93) + shard(42, 15, 24, 48, -18) + shard(21, 54, 11, 21, 23))
    pieces.ne = svg(97, 93, sky(15, 97, 93) + shard(55, 54, 70, 39, 0))
    return pieces
}
