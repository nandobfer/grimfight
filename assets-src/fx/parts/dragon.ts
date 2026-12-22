import {bossRune} from './adventure-boss.ts'
import type {FxRigDefinition} from '../../../scripts/fx-rig/compose.ts'

/** Square tiles share the warning/rupture timeline of the seal. Positive X is forward. */
export function dragonTile(kind:'breath'|'thrust'|'sweep'|'blast'):FxRigDefinition {
    const rune=bossRune('dragon')
    return {...rune,id:`dragon-${kind}`,orientation:kind==='blast'?'radial':'right',layers:[{id:kind,draw(t,random){
        const burst=Math.max(0,(t-.4)/.6)
        const alpha=t<.4 ? .32+t : (1-burst)**2
        const trails=Array.from({length:9},(_,i)=>{
            const y=(i-4)*8, tip=18+random()*25
            return `<path d="M-44 ${y}Q-12 ${y-16} ${tip} ${y+4}L0 ${y+3}L-24 ${y+7}Z" fill="${i%2?'#ff7617':'#ffc032'}"/><path d="M-35 ${y}L${tip-12} ${y+2}L-8 ${y-4}Z" fill="#fff3a0"/>`
        }).join('')
        const slash=kind==='thrust'?'<path d="M-46 0L14 -6L8 -17L46 0L8 17L14 6Z" fill="#fff6b8" stroke="#ffac49" stroke-width="3"/>':
            `<path d="M18 -32Q${55-burst*12} 0 18 32Q30 0 18 -32Z" fill="#fff5c3" stroke="#ff8227" stroke-width="3"/>`
        const sparks=Array.from({length:6},()=>`<circle cx="${random()*48-20}" cy="${random()*36-18}" r="1.4" fill="#ffd576"/>`).join('')
        return `<g opacity="${alpha}" transform="scale(.89)"><circle r="${18+burst*27}" fill="url(#aura)"/>${kind==='blast'?rune.layers[0].draw(t,random,rune.palette):kind==='breath'?trails:slash}${sparks}</g>`
    }}]}
}
