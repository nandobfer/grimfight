import { emit, type FxPalette, type FxLayer } from '../../../scripts/fx-rig/compose.ts'

export const shield = { shadow: '#392099', violet: '#8844ff', iris: '#ba8aff', pearl: '#fff5ff', blue: '#777aff' }

export function gradients(p: FxPalette) {
    return `<radialGradient id="aura">
        <stop offset="65%" stop-color="${p.shadow}" stop-opacity="0"/>
        <stop offset="80%" stop-color="${p.violet}" stop-opacity=".84"/>
        <stop offset="100%" stop-color="${p.violet}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glass">
        <stop offset="30%" stop-color="${p.shadow}" stop-opacity=".03"/>
        <stop offset="73%" stop-color="${p.blue}" stop-opacity=".19"/>
        <stop offset="90%" stop-color="${p.violet}" stop-opacity=".57"/>
        <stop offset="100%" stop-color="${p.iris}" stop-opacity=".85"/>
    </radialGradient>
    <linearGradient id="rim" x2="35%" y2="100%">
        <stop stop-color="${p.pearl}"/><stop offset="45%" stop-color="${p.iris}"/>
        <stop offset="80%" stop-color="${p.blue}"/><stop offset="100%" stop-color="${p.pearl}"/>
    </linearGradient>`
}

export const membrane = () => '<circle r="74" fill="url(#glass)" stroke="url(#rim)" stroke-width="4"/>'

// Opposing tips meet at the pulse and peel away again at the end.
export function arcs(radius: number, count: number, width: number): FxLayer['draw'] {
    return (t, _, p) => {
        const closure = Math.min(1, t / .36, (1 - t) / .32)
        const half = (.18 + .81 * closure) * Math.PI / count
        const x = radius * Math.cos(half), y = radius * Math.sin(half)
        return Array.from({length: count}, (_, i) => `<g transform="rotate(${360*i/count})">
            <path d="M${x} ${-y} A${radius} ${radius} 0 0 1 ${x} ${y} Q${radius + width} 0 ${x} ${-y}" fill="${p.iris}"/>
            <path d="M${x} ${-y} A${radius} ${radius} 0 0 1 ${x} ${y}" fill="none" stroke="${p.pearl}" stroke-width="${width}" stroke-linecap="round"/>
        </g>`).join('')
    }
}

export const reflections: FxLayer['draw'] = (t, _, p) => `<g fill="${p.pearl}">
    <path d="M-66 -7 Q-61 -57 -9 -66 Q${-50 + 22*t} -48 -66 -7" opacity=".76"/>
    <ellipse cx="-28" cy="-47" rx="10" ry="4" transform="rotate(-32 -28 -47)"/>
    <path d="M63 2 Q60 51 7 65 Q${44 + 18*t} 44 63 2" opacity=".52"/>
</g>`

export const motes: FxLayer['draw'] = (t, random, p) =>
    emit({ count: 24, spread: .65, life: .35 }, t, random, (age, a, b) => {
        const angle = 360*a + 30*age, r = 61 + 24*age
        const size = (.45 + b*.55)*Math.sin(Math.PI*age)
        return `<path transform="rotate(${angle}) translate(${r} 0) scale(${size})" fill="${p.pearl}" d="M-6 0 Q0 -1 0 -9 Q1 0 6 0 Q0 1 0 9 Q-1 0 -6 0"/>`
    })
