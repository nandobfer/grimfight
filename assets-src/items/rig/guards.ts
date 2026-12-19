import type { Material } from "./materials.ts"

// Two independently swept quillons leave the blade exposed above the socket.
export function wingGuard(metal: Material, span: number, left: number, right: number) {
    return [left, right].map((rise, i) => `<g transform="scale(${(i ? 1 : -1) * span / 60} 1)">
        <path d="M0 9L21 3 30 ${-rise} 17 -6 6 -10 0 -5Z" fill="url(#${metal})" stroke="#130c27" stroke-width="2.5"/>
        <path d="M3 -4L7 -9 17 -5 29 ${1-rise} 19 0Z" fill="#fff9ce"/>
        <path d="M6 6L19 0 27 ${5-rise} 20 3Z" fill="#471335"/>
    </g>`).join("")
}
export function guard(metal: Material, span: number, hook: number) {
    return `<g transform="scale(${span / 52} 1)">${[-1, 1]
        .map(
            (sign) => `<g transform="scale(${sign} 1)">
    <path d="M-2 -8Q16 -1 26 ${-hook}L21 4 5 6 0 11Z" fill="url(#${metal})" stroke="#140d22" stroke-width="2"/>
    <path d="M0 -8Q16 -1 26 ${-hook}L18 0 0 -2Z" fill="#fff5da"/></g>`,
        )
        .join("")}</g>`
}
