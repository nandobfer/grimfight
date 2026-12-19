import type { Material } from './materials.ts'

// The first joint is at the origin. Alternate open links and edge-on connectors.
export function chainArc(radius: number, sweep: number, count: number, metal: Material) {
    const step = sweep / count
    const half = radius * Math.sin(step * Math.PI / 360)
    return Array.from({length:count}, (_,i) => {
        const ry = i%2 ? 2 : 6
        return `<g transform="rotate(${(i+.5)*step} 0 ${radius}) translate(0 ${radius*(1-Math.cos(step*Math.PI/360))})" fill="none">
            <ellipse rx="${half}" ry="${ry}" stroke="#130c25" stroke-width="8"/>
            <ellipse rx="${half}" ry="${ry}" stroke="url(#${metal})" stroke-width="4.8"/>
            <path d="M${-half} 0Q${-half} ${-ry} 0 ${-ry}" stroke="white" stroke-width="2.5"/>
        </g>`
    }).join('')
}
