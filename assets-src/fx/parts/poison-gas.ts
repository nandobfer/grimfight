import type { FxLayer, FxPalette } from "../../../scripts/fx-rig/compose.ts"

// The exporter distorts the whole plume once, so neighboring eddies share the same flow.
export function gasDefs(p: FxPalette) {
    const gradient = (id: string, light: string, mid: string) => `
        <radialGradient id="${id}">
            <stop stop-color="${light}"/>
            <stop offset=".42" stop-color="${mid}" stop-opacity=".68"/>
            <stop offset=".77" stop-color="${mid}" stop-opacity=".15"/>
            <stop offset="1" stop-color="${mid}" stop-opacity="0"/>
        </radialGradient>`
    return `${gradient('haze', p.deep, p.shade)}${gradient('billow', p.acid, p.gel)}
        ${gradient('curl', p.glint, p.acid)}${gradient('fringe', p.gel, p.deep)}
        ${gradient('tips', p.gel, p.gel)}${gradient('veil', p.gel, p.deep)}${gradient('smoke', p.deep, p.gel)}
        <filter id="drift" x="-50%" y="-50%" width="200%" height="200%">
            <feTurbulence type="fractalNoise" baseFrequency=".075" numOctaves="3" seed="134" result="noise"/>
            <feDisplacementMap in="SourceGraphic" in2="noise" scale="15" xChannelSelector="R" yChannelSelector="G"/>
            <feGaussianBlur stdDeviation="1.15"/>
        </filter>`
}

/** A trail of increasingly small soft volumes coils around each moving center. */
export function vaporBank(radius: number, fill: string, count: number, reach: number, size: number): FxLayer['draw'] {
    return (t, random) => {
        const expansion = Math.sin(Math.min(1, t / .3) * Math.PI / 2)
        const banks = Array.from({length: count}, (_, i) => {
            const phase = random() * Math.PI * 2
            const spin = (i % 2 ? 1 : -1) * t * (3 + random() * 4)
            const angle = (i + random() * .7) * Math.PI * 2 / count + spin * .19
            const spread = reach > .6 ? 1 : .76 + .24 * expansion
            const lane = radius * reach * (.79 + .21 * random()) * (spread + .08 * Math.sin(phase + spin))
            const width = radius * size * (.75 + random() * .25) * (.76 + .24 * expansion)
            const opacity = (.56 + random() * .44) * (1 - Math.max(0, t - .78) * random() * 4)
            const curls = Array.from({length: 8}, (_, j) => {
                const u = j / 8
                const turn = phase + spin + u * 4.7
                const d = width * (.21 + .47 * u)
                const x = Math.cos(turn) * d
                const y = Math.sin(turn) * d
                const rx = width * (.79 - .56 * u)
                const ry = rx * (.7 + .22 * Math.cos(turn + spin * .4))
                return `<ellipse rx="${rx}" ry="${ry}" transform="translate(${x} ${y}) rotate(${turn * 180 / Math.PI + 90})"/>`
            }).join('')
            return `<g transform="translate(${lane * Math.cos(angle)} ${lane * Math.sin(angle)})" opacity="${opacity}" fill="url(#${fill})">${curls}</g>`
        })
        return banks.join('')
    }
}

// Broad folds near the ground roll at different rates as the higher wisps peel away.
export function rollingBank(fill: string, count: number, spread: number, level: number, size: number): FxLayer['draw'] {
    return (t, random) => {
        const folds = Array.from({length: count}, (_, i) => {
            const phase = random() * Math.PI * 2 + t * (5 + random() * 5)
            const x = spread * (2 * i / (count - 1) - 1) + 2 * Math.cos(phase)
            const y = level + 3 * Math.sin(phase) - 11 * t ** 5
            const r = size * (.83 + .15 * Math.cos(phase * 1.4))
            return `<ellipse transform="translate(${x} ${y}) rotate(${32 * Math.sin(phase)})"
                rx="${r}" ry="${r * (.65 + .35 * random())}" opacity="${.6 + .35 * random()}" fill="url(#${fill})"/>`
        })
        return `<g transform="scale(.8 .85)" filter="url(#drift)">${folds.join('')}</g>`
    }
}

// Overlapping generations curl upwards. Each puff fades before its trajectory wraps.
export const risingVapor: FxLayer['draw'] = (t, random) => {
    return Array.from({ length: 15 }, (_, i) => {
        const age = (t * 1.55 + i / 15 * (.38 + .62 * Math.min(1, t * 4))) % 1
        const phase = random() * Math.PI * 2
        const drift = 6 * Math.sin(phase + age * 4)
        const x = (random() - .5) * 23 + drift
        const y = -3 - age * (19 + 7 * random()) - 6 * t ** 4
        const size = 6 + 3 * age + random()
        const alpha = (.32 + .22 * random()) * Math.sin(Math.PI * age) * (1 - .75 * age)
        return `<g transform="translate(${x} ${y}) rotate(${drift * 6})" opacity="${alpha}">
            <ellipse rx="${size}" ry="${size * .85}" fill="url(#smoke)"/>
            <ellipse cx="${drift * .6}" cy="-3" rx="${size * .7}" ry="${size}" fill="url(#veil)"/>
        </g>`
    }).join('')
}
