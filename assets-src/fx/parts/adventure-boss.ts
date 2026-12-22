import type { FxRigDefinition } from '../../../scripts/fx-rig/compose.ts'

const materials = {
    dragon: ['#ffd764','#df4018','M-7 -8L-10 -26L-4 -21L2 -43L3 -23L10 -30L6 -10L0 -4Z'],
    solar: ['#ffdc69','#2e396d','M-2 -7L-6 -24L0 -44L6 -24L2 -7Z'],
    abyss: ['#62fff6','#7722cc','M0 -8Q-18 -16 6 -42Q-3 -21 7 -14L0 -8Z'],
    royal: ['#ffaf41','#9c1637','M-5 -9L-3 -27L0 -40L4 -25L5 -9L0 -4Z'],
    glacial: ['#87fdff','#3161d6','M-8 -12L-6 -28L3 -41L8 -18L1 -6Z'],
    infernal: ['#ffe877','#db3018','M-8 -9Q-13 -21 0 -41L0 -24L7 -32Q12 -12 0 -5Z'],
    funerary: ['#78ffdb','#292351','M-4 -6L-9 -27L-4 -38L4 -38L9 -27L2 -24L6 -8L0 -19Z'],
    ancient: ['#dcff61','#704027','M-6 -7Q6 -19 -5 -40Q6 -34 5 -22L12 -28Q9 -13 2 -6Z'],
}

export function bossRune(theme: keyof typeof materials): FxRigDefinition {
    const [light, dark, shard] = materials[theme]
    return {
        id: `boss-${theme}`, width: 96, height: 96, resolution: 1, seed: 215,
        orientation: 'radial', anchor: {x: .5,y: .5}, palette: {light,dark},
        clip: { count: 20, fps: 30, loop: false, phases: [['warning',0],['rupture',.4],['fade',.72]] },
        defs: () => `<radialGradient id="aura"><stop stop-color="#fff"/><stop offset=".45" stop-color="${light}"/><stop offset="1" stop-color="${dark}" stop-opacity="0"/></radialGradient>`,
        layers: [{id:'seal', draw(t, random) {
            const charge = t < .4, p = Math.max(0,(t-.4)/.6)
            const alpha = charge ? .65 + .8*t : Math.min(1,2*(1-p)+.03)
            return `<g opacity="${alpha}"><circle r="${charge?20+t*56:46}" fill="url(#aura)" opacity="${charge?.45:1-p}"/>
                <circle r="${charge?34:29+14*p}" fill="none" stroke="${light}" stroke-width="${charge?1:4*(1-p)}"/>
                ${Array.from({length:10},(_,i)=>`<g transform="rotate(${36*i+(theme==='abyss'?-t*150:charge?t*60:0)})">
                    ${charge ? `<path d="M-6 -31L0 -41L6 -31M0 -32V-21L4 -17L0 -9" fill="none" stroke="${light}" stroke-width="2"/><circle cx="9" cy="${-19-random()*12}" r="1.5" fill="#fffde7"/>` :
                    `<g transform="scale(${(.73+random()*.25)*Math.min(1,.65+p*2)})"><path d="${shard}" fill="${dark}" stroke="${light}" stroke-width="2"/><path d="M-3 -12L0 -36L2 -22Z" fill="#fffde7"/></g>
                    <path transform="translate(9 ${-13-28*p})" d="M-2 0L0 -4L2 0L1 3Z" fill="${light}"/>`}</g>`).join('')}</g>`
        }}],
    }
}
