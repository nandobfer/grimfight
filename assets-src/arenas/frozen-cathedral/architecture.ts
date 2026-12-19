import { repeat, svg } from "../shared/art.ts"

const defs = `<defs>
<linearGradient id="pillar"><stop stop-color="#0d1424"/><stop offset=".17" stop-color="#4d6580"/><stop offset=".24" stop-color="#25364b"/><stop offset=".46" stop-color="#101829"/><stop offset=".75" stop-color="#364960"/><stop offset="1" stop-color="#080e19"/></linearGradient>
<linearGradient id="snow" x2="0" y2="1"><stop stop-color="#ddfaff"/><stop offset=".28" stop-color="#87b7d3"/><stop offset="1" stop-color="#344b6a"/></linearGradient>
<linearGradient id="glass" x2="0" y2="1"><stop stop-color="#17469e"/><stop offset=".5" stop-color="#32aaff"/><stop offset="1" stop-color="#e3ffff"/></linearGradient>
<radialGradient id="aura"><stop stop-color="#7eefff" stop-opacity=".55"/><stop offset="1" stop-color="#227aff" stop-opacity="0"/></radialGradient></defs>`

function frost(width: number, seed: number) {
  return `<path d="M0 3${repeat(width, (i) => `L${i + 1} ${1.5 + Math.sin(i * 0.32 + seed) + 0.5 * Math.cos(i * 2)}`)}V5${repeat(width, (i) => `L${width - i - 1} ${5 + Math.sin(i * 0.57) + Math.cos(i * 1.23 + seed)}`)}Z" fill="url(#snow)"/>
    ${repeat(Math.floor(width / 5), (i) => `<path transform="translate(${i * 5 + 1} 4)" d="M0 0L1.4 ${3 + ((i * 7 + seed) % 12)} 3 0Z" fill="url(#snow)"/>`)}`
}

const arch = `<path d="M-19 63V32Q-19 16 0 2Q19 16 19 32V63Z" fill="#080f20" stroke="#536780" stroke-width="3"/>
    <path d="M-15 63V32Q-14 17 0 7Q14 17 15 32V63" fill="url(#pillar)" stroke="#080f1b" stroke-width="2"/>
    <path d="M-10 57V31Q-10 23 0 15Q10 23 10 31V57Z" fill="#0a1731" stroke="#627e98"/>
    ${[-5, 5].map((x) => `<path transform="translate(${x} 0)" d="M-3 54V33L0 26 3 33V54Z" fill="url(#glass)" opacity=".74"/>`).join("")}
    <path d="M-20 30Q-19 16 0 1Q18 14 20 30L15 20 14 27 12 17 0 6 -9 15 -11 23 -12 18Z" fill="url(#snow)"/>
    <path d="M-19 58H19L22 65H-22Z" fill="#1b2d47" stroke="#65839e"/>`

const roseWindow = svg(
  178,
  77,
  `${defs}<g transform="translate(89 0)">
    <path d="M-66 73V33L-48 6 -30 19 0 0 30 19 48 6 66 33V73Z" fill="#0a1325"/>
    ${[-47, 47].map((x) => `<g transform="translate(${x} 4)">${arch}</g>`).join("")}
    <g transform="translate(0 33)">
    <circle r="32" fill="url(#pillar)" stroke="#8cabca"/><circle r="29" fill="#081630" stroke="#111b2a" stroke-width="3"/>
    <circle r="26" fill="#1346a2" stroke="#91cfea" stroke-width="1.5"/>
    ${repeat(
      12,
      (
        i,
      ) => `<g transform="rotate(${i * 30})"><path d="M0 -27L6 -21 3 -10 0 -5 -3 -10 -6 -21Z" stroke="#06193b" stroke-width="1.8" fill="url(#glass)"/>
    <path d="M0 -24L3 -20 0 -14 -3 -20Z" fill="#bcefff"/><circle cx="4.5" cy="-16.8" r="1.25" fill="#6facff"/></g>`,
    )}
    <circle r="8" fill="#3db5ff" stroke="#071939" stroke-width="2"/><path d="M0 -7L2 -2 7 0 2 2 0 7 -2 2 -7 0 -2 -2Z" fill="white"/>
    <circle r="43" fill="url(#aura)" opacity=".47"/></g>
    ${repeat(3, (i) => `<path d="M${-62 - i * 5} ${64 + i * 4}h${124 + i * 10}l5 4H${-67 - i * 5}Z" fill="#16243e" stroke="#688ba7"/>`)}
    <ellipse cy="64" rx="54" ry="18" fill="url(#aura)"/></g>`,
)

const buttress = svg(
  60,
  100,
  `${defs}<g transform="translate(30 0)">
    <path d="M-12 9H12L23 89H-23Z" fill="url(#pillar)" stroke="#070c17" stroke-width="3"/>
    <g transform="translate(0 10) scale(.7 1)">${arch}</g>
    ${[0, 69, 82].map((y, i) => `<g transform="translate(${-17 - 5 * i} ${y})"><rect width="${34 + 10 * i}" height="15" rx="2" fill="url(#pillar)" stroke="#080f20"/>${frost(34 + 10 * i, i)}</g>`).join("")}
    ${[-19, 17, 11, -13]
      .map(
        (x, i) => `<g transform="translate(${x} 71) rotate(${x}) scale(1 ${0.65 + i * 0.17})">
    <path d="M-5 0L-4 -21 0 -30 5 -22 4 -3Z" fill="#336692" stroke="#87c6de"/><path d="M0 -30L1 -17 -5 0 -4 -21Z" fill="#9de5fa"/><path d="M1 -17L5 -22 4 -3Z" fill="#183862"/></g>`,
      )
      .join("")}</g>`,
)

// The mouldings meet on the diagonal return of each corner.
function course(seed: number, north = false) {
  return `<rect width="96" height="96" fill="#090f1d"/>
    ${repeat(4, (j) => repeat(3, (i) => `<g transform="translate(${i * 48 - (j % 2) * 24} ${j * 22})"><path d="M1 3L4 1H44L47 4V21H1Z" fill="url(#pillar)"/><path d="M1 20V3L4 1H44" fill="none" stroke="#496079"/></g>`))}
    ${[5, 30, 74, 85].map((y) => `<path d="M0 ${y}h96" stroke="#080d18" stroke-width="7"/><path d="M0 ${y - 2}h96" stroke="#4d6782" stroke-width="2"/>`).join("")}
    ${
      north
        ? repeat(3, (i) => `<g transform="translate(${16 + i * 32} 34) scale(.74 .6)">${arch}</g>`)
        : `
    <path d="M0 36H96V69H0Z" fill="#111e30" opacity=".58"/>
    <path d="M0 44H96M0 62H96" stroke="#657c92"/>
    <path d="M18 52L48 32 78 52 48 72Z" fill="url(#pillar)" stroke="#627e94" stroke-width="2"/>
    <path d="M27 52L48 37 69 52 48 67Z" fill="#0b1628" stroke="#080c19"/>
    <path d="M31 52L44 49 48 39 52 49 65 52 52 55 48 65 44 55Z" fill="url(#snow)"/>
    <path d="M0 17Q${16 + seed * 8} 9 53 18T96 17V26H0Z" fill="url(#snow)" opacity=".7"/>`
    }
    <g transform="translate(0 24) scale(1 ${north ? 1 : 0.4})">${frost(96, seed)}</g><g transform="translate(0 78) scale(1 .78)">${frost(96, seed + 2)}</g>`
}

export function architecture() {
  const parts: Record<string, Buffer> = {
    roseWindow,
    buttress,
    frostCornice: svg(
      87,
      37,
      `${defs}<path d="M1 6H86V15H1Z" fill="url(#pillar)" stroke="#0c1623"/><g transform="translate(0 3) scale(1 1.75)">${frost(87, 3)}</g>`,
    ),
  }
  for (const [rotation, side] of ["n", "e", "s", "w"].entries()) {
    const turn = `rotate(${rotation * 90} 48 48)`
    for (let i = 0; i < 4; i++)
      parts[side + i] = svg(64, 64, `${defs}<g transform="scale(.6666667) ${turn}">${course(i, side === "n")}</g>`)
    parts[["nw", "ne", "se", "sw"][rotation]] = svg(
      64,
      64,
      `${defs}<g transform="scale(.6666667)"><clipPath id="return"><path d="M0 0V96H96Z"/></clipPath>
            <g transform="${turn}">${course(1)}<g clip-path="url(#return)"><g transform="matrix(0 1 1 0 0 0)">${course(2)}</g></g>
            <path d="M0 0L96 96" stroke="#152339" stroke-width="7"/><path d="M0 0L96 96" stroke="#7895aa" stroke-width="2"/>
            <path d="M14 14L45 22 57 55 22 45Z" fill="url(#pillar)" stroke="#6686a1"/><path d="M14 14L45 22 35 32 22 45Z" fill="url(#snow)"/></g></g>`,
    )
  }
  return parts
}
