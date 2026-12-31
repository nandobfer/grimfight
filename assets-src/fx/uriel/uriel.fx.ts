import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"

const rays=(count:number,draw:(i:number)=>string)=>Array.from({length:count},(_,i)=>
    `<g transform="rotate(${360*i/count})">${draw(i)}</g>`).join("")
const ring=(r:number,w=1)=>`<circle r="${r}" stroke="#fff1a3" stroke-width="${w}" fill="none"/>`
const halo=`<circle r="60" fill="url(#sun)"/>`
const sparks=(t:number)=>rays(29,i=>{
    const age=(i*.37+t)%1
    return `<circle cy="${-25-29*age}" r="${1.4*Math.sin(age*Math.PI)}" fill="#ffdf58"/>`
})
function clip(name:string,loop:boolean,draw:(t:number)=>string):FxRigDefinition {
    return {id:`uriel-${name}`,seed:270,width:128,height:128,resolution:1,orientation:"radial",anchor:{x:.5,y:.5},
        palette:{gold:"#ffbd32"},clip:{count:16,fps:20,loop,phases:[["fire",0]]},
        defs:()=>`<radialGradient id="sun"><stop stop-color="white"/><stop offset=".45" stop-color="#ffcc35" stop-opacity=".65"/><stop offset="1" stop-color="#ff7800" stop-opacity="0"/></radialGradient>
            <linearGradient id="flare" x2="0" y2="1"><stop stop-color="#ff6700"/><stop offset=".5" stop-color="#ffcf24"/><stop offset="1" stop-color="white"/></linearGradient>`,
        layers:[{id:"light",draw}]}
}
export const urielEffects=[
    clip("cleave",false,t=>`<g opacity="${Math.min(1,3*(1-t))}" transform="translate(${(t-.5)*7} 0)">
        <path fill="url(#flare)" d="M-59 36 Q-16 -79 58 12 Q-8 -42 -59 36"/>
        <path stroke="white" fill="none" stroke-width="4" d="M-54 27 Q-14 -62 55 10"/>
        <path stroke="#ff9c12" fill="none" stroke-width="2" d="M-51 10 Q-14 -68 50 -2"/>${sparks(t)}</g>`),
    clip("radiant-heat",true,t=>`<g opacity=".36">${halo}${ring(56,1.5)}${ring(46+8*t)}
        ${rays(13,i=>`<path transform="translate(0 ${Math.sin(i+t*6.28)*3})" d="M0 -51L3 -42L-2 -40L2 -32" fill="none" stroke="#ffb52d"/>`)}</g>${sparks(t)}`),
    clip("wing-glow",true,t=>`<g opacity="${.68+.22*Math.cos(t*6.28)}">${[-1,1].map(s=>`<g transform="translate(${s*31} 0) scale(.46 .78)">${halo}</g>`).join("")}</g>`),
    clip("light-pillar",false,t=>`<g opacity="${.25+.7*t}">${halo}<path d="M-6 -60H6L21 55H-21Z" fill="url(#flare)"/><path d="M0 -58V55" stroke="white" stroke-width="4"/>${sparks(t)}</g>`),
    clip("celestial-wrath",false,t=>`<g opacity="${1-t}">${halo}${ring(56,2)}${ring(9+46*t,5)}${rays(18,()=>'<path fill="url(#flare)" d="M0 -56L3 -14L-3 -14Z"/>')}</g>`),
    clip("consecrated-ground",true,t=>`<g opacity=".47">${ring(56)}${ring(49)}${ring(22)}
        ${rays(6,()=>'<path stroke="#ffd339" stroke-width="1.4" fill="none" d="M0 -46L19 -11L0 -18L-19 -11Z M0 -45V-12"/>')}
        ${rays(36,i=>`<path transform="translate(0 -49) scale(1 ${1+.36*Math.sin(t*6.28+i)})" fill="url(#flare)" d="M0 -9Q6 -1 0 1Q-3 1 0 -9"/>`)}</g>${sparks(t)}`),
    clip("ground-end",false,t=>`<g opacity="${1-t}">${ring(56-24*t)}${Array.from({length:60},(_,i)=>`<path fill="#ffe47a" transform="translate(${47*Math.cos(i)} ${32*Math.sin(i)-25*t})" d="M0 -4L2 0L0 2L-1 0Z"/>`).join("")}</g>`)
]
