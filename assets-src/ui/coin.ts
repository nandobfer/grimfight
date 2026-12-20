import { gilding, metal } from "./materials.ts"
import { coin } from "../../src/game/ui/CounterAssets.ts"

export function turn(i: number) {
    const angle = (i * Math.PI * 2) / coin.frames
    const face = Math.cos(angle),
        width = Math.abs(face),
        edge = Math.sin(angle) * 5
    const stamp = face > 0 ? "M0 -17 L5 -5 14 0 5 5 0 17 -5 5 -14 0 -5 -5Z" : "M-14 -10 L-6 -4 0 -14 6 -4 14 -10 10 9 H-10Z"
    const band = Array.from({ length: 11 }, (_, j) => `<ellipse cx="${edge * (j / 5 - 1)}" rx="${Math.max(1, 26 * width)}" ry="28"/>`).join(
        "",
    )
    return `<defs>${gilding}${metal("gold", ["#ffef79", "#ffc021", "#cb6209"])}<clipPath id="disc"><circle r="23"/></clipPath></defs>
    <g transform="translate(32 32)"><g stroke="#461f11" stroke-width="4">${band}</g><g fill="url(#rim)">${band}</g>
    ${Array.from({ length: 9 }, (_, k) => `<path d="M${-Math.sign(edge) * 26 * width - Math.abs(edge)} ${24 - k * 6}h${Math.abs(edge) * 2}" stroke="#713208" opacity=".7"/>`).join("")}
    ${
        width < 0.01
            ? ""
            : `<g transform="translate(${Math.sign(face) * edge} 0) scale(${width} 1)">
    <ellipse rx="26" ry="28" fill="url(#rim)" stroke="#ffdf68" stroke-width="2"/>
    <circle r="21" fill="url(#gold)" stroke="#984607" stroke-width="3"/>
    <path d="${stamp}" fill="#ffea72" stroke="#a14a06" stroke-width="3"/>
    <g clip-path="url(#disc)"><path d="M${edge * 6} -30l-21 60" stroke="#ffffce" opacity=".5" stroke-width="9"/></g>
    <path d="M-21 -16L-15 -19 -13 -26 -10 -20 -4 -19 -11 -16 -13 -10 -15 -16Z" fill="white"/></g>`
    }</g>`
}
