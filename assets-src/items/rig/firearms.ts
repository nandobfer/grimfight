import type { Material } from './materials.ts'

// Local +X follows the bore. The front radius controls the flare independently of the breech.
export function barrel(length: number, rear: number, front: number, metal: Material) {
    return `<path d="M0 -${rear}L${length} -${front}V${front}L0 ${rear}Z" fill="url(#${metal})" stroke="#09071a" stroke-width="3"/>
        <path d="M0 -${rear*.78}L${length} -${front*.85}V-${front*.48}L0 -${rear*.38}Z" fill="#deffff" opacity=".85"/>
        <path d="M0 0L${length} ${front*.12}V${front*.84}L0 ${rear*.8}Z" fill="#100c24" opacity=".88"/>`
}

export function muzzle(rx: number, ry: number, rim: number, metal: Material) {
    // Perspective can consume at most half the remaining vertical opening.
    const innerY = ry - rim
    const depth = Math.min(rim, 2 * innerY)
    return `<ellipse rx="${rx}" ry="${ry}" stroke="#14091d" stroke-width="2" fill="url(#${metal})"/>
        <ellipse rx="${rx-rim}" ry="${ry-rim}" fill="#713022"/>
        <ellipse cx="${depth*.32}" cy="${depth*.35}" rx="${rx-rim*.98}" ry="${innerY-depth*.25}" fill="#070618"/>
        <path d="M-${rx*.92} -${ry*.12}Q-${rx*.7} -${ry} ${rx*.14} -${ry*.9}" fill="none" stroke="#fffde1" stroke-width="${rim*.43}"/>`
}

export function retainingRing(x: number, radius: number, width: number, metal: Material) {
    return `<g transform="translate(${x} 0) scale(${width/10} ${radius/20})">
        <path d="M0 -20Q-11 0 0 20H10Q-1 0 10 -20Z" fill="url(#${metal})" stroke="#190c23" stroke-width="2"/>
        <path d="M0 -18H8L4 -9H-4Z" fill="#fffad9"/></g>`
}

export function mechanicalPlate(path: string, metal: Material, bolts: [number, number][]) {
    return `<path d="${path}" fill="url(#${metal})" stroke="#10091e" stroke-width="3" stroke-linejoin="round"/>
        ${bolts.map(([x,y])=>`<circle cx="${x}" cy="${y}" r="2.6" fill="url(#gold)" stroke="#170c21"/>`).join('')}`
}

export function energyChamber(x: number, y: number, radius: number, metal: Material, color: string) {
    return `<g transform="translate(${x} ${y}) scale(${radius/16})">
        ${muzzle(16,16,4,metal)}
        <path d="M-11 0L-6 -10H6L11 0 6 10H-6Z" fill="${color}"/>
        <path d="M-8 -2L1 -8 8 0 -2 6Z" fill="#fffccc"/><path d="M-7 0L0 5 10 0 5 9H-5Z" fill="#280027" opacity=".35"/></g>`
}
