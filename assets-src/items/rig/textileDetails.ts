import { bezel } from './mounts.ts'
import { at } from './hands.ts'
import { hem } from './textiles.ts'

export function clasp(radius: number, rays = 0) {
    return Array.from({length:rays}, (_,i) => at(0,0,i*360/rays,
        `<path d="M-6 -6L0 -${radius+10} 6 -6Z" fill="url(#gold)" stroke="#642008" stroke-width="2"/>`)).join('') +
        bezel(radius, radius*.38, 'gold', 1)
}

export function buckle(w: number, h: number) {
    const rim = `<rect x="-${w}" y="-${h}" width="${2*w}" height="${2*h}" rx="6"/>`
    return `<g fill="none" stroke="#210e1b" stroke-width="13">${rim}</g>
        <g fill="none" stroke="url(#gold)" stroke-width="9">${rim}</g>` +
        hem(`M${-w-3} 0H5L10 -3`, '#160c22', 10) + hem(`M${-w-3} 0H5L10 -3`, 'url(#silver)', 6)
}

export function eyelet(radius: number) {
    return `<circle r="${radius}" fill="#180a12" stroke="url(#gold)" stroke-width="3"/>`
}

export function stitches(path: string, color: string) {
    return `<g stroke-dasharray="4 4">${hem(path,color,2)}</g>`
}

export function flame(height: number, lean: number) {
    return `<path d="M0 2 Q-14 -2 -6 -15 L-4 -8 Q3 -12 ${lean} -${height} Q18 -4 0 2" fill="#ff7200"/>
        <path d="M0 1 Q-6 -3 3 -14 Q7 -3 0 1" fill="#fff779"/>`
}
