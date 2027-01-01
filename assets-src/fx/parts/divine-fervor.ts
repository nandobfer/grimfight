import type { FxLayer } from "../../../scripts/fx-rig/compose.ts"

export const crown:FxLayer["draw"]=(t,_,p)=>{
    const phase=(27*t-7)/20
    return `<g fill="none" stroke="${p.gold}" transform="rotate(${phase*30})">
        <circle r="16" stroke-width="6" opacity=".22"/><circle r="18"/><circle r="15" stroke="${p.light}" stroke-width="1.6"/>
        ${Array.from({length:12},(_,i)=>`<path transform="rotate(${30*i})" fill="${p.light}" d="M0 -17L1 -20L0 ${-23-2*Math.cos(phase*Math.PI*2)}L-1 -20Z"/>`).join("")}</g>`
}
export const motes:FxLayer["draw"]=(t,r,p)=>Array.from({length:18},()=>{
    const age=(t*27/20+r())%1
    return `<path transform="translate(${r()*58-29} ${44-78*age}) scale(${Math.sin(age*Math.PI)})" fill="${p.light}" d="M0 -3L1 0L0 3L-1 0Z"/>`
}).join("")
