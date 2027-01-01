import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { holy, gradients, halo, glint } from "./holy.ts"

function rite(id: string, count: number, draw: FxRigDefinition["layers"][number]["draw"], loop = false): FxRigDefinition {
    const bolt = id === "cassio-bolt"
    return {
        id, seed: 269, width: bolt ? 64 : 112, height: bolt ? 20 : 112,
        resolution: bolt ? 2 : 1, anchor: { x: .5, y: .5 },
        orientation: bolt ? "right" : "radial", palette: holy, defs: gradients,
        clip: { fps: 40, count, loop, phases: [["start", 0]] },
        layers: [{ id: "rite", draw }],
    }
}
function cross(vertical: number, horizontal: number) {
    return `<g transform="translate(0 -5)">${[vertical,horizontal].map((length,i) =>
        `<g transform="rotate(${90*i}) scale(1 ${length})">
        <path d="M0 -1 L4 0 L0 1 L-4 0Z" fill="#ffae21"/>
        <path d="M0 -1 L2 0 L0 1 L-2 0Z" fill="#ffffe4"/></g>`).join("")}</g>`
}
function smoke(rise: boolean) {
    return rite(rise ? "last-rites-emerge" : "last-rites-vanish", 12, (t,r,p) => {
        const age = rise ? 1-t : t
        const opacity = (1 - t * t) * (rise ? Math.min(1, .72 + 3 * t) : 1)
        return `<g opacity="${opacity}">${Array.from({length:32},(_,i)=>{
            const x=(r()-.5)*(18+42*age), y=18-r()*(32+26*age)
            return i<16 ? `<circle cx="${x}" cy="${y}" r="${4+r()*8}" fill="${i%2?"#0a0810":"#211c2c"}" opacity=".82"/>` : glint(x,y,1+r()*2,p)
        }).join("")}</g>`
    })
}
export const cassioEffects = [
    rite("cassio-bolt", 8, (t, r) => `<path d="M-29 0L2 -1L2 1Z" fill="#ffc44e" opacity="${.36+.18*Math.sin(6.28*t+2*Math.PI*r())}"/>
        <path d="M-13 -3L-6 -1H8V1H-6L-13 3L-11 0Z" fill="#28202a" stroke="#d9a649" stroke-width=".6"/>
        <path d="M4 -3L14 0L4 3L6 0Z" fill="#ffc332"/><path d="M4 -3L14 0H6Z" fill="#fff6b2"/>`,true),
    rite("last-rites-mark", 20, (t, r) => `<g transform="scale(${.92+.08*Math.sin(t*6.28+2*Math.PI*r())})">${halo(13,14)}<path d="M0 -8V9M-6 -3H6" stroke="#62370c" stroke-width="5"/><path d="M0 -8V9M-6 -3H6" stroke="#ffe16a" stroke-width="3"/></g>`,true),
    smoke(false), smoke(true),
    rite("last-rites-cross",12,(t,r,p)=>`<g opacity="${Math.min(1, (1 - t) * 3)}">${halo(38,46)}${cross(Math.min(42,18+t*130),Math.min(34,Math.max(0,t-.15)*170))}${glint(0,-5,(12-8*t)*(.9+.2*r()),p)}</g>`),
    rite("last-rites-shatter",14,(t,r,p)=>`<g opacity="${(1-t)*Math.min(1,.68+4*t)}">${Array.from({length:40},(_,i)=>{
        const a=(r()-.5)*68
        return glint((i%2?a:0)+(r()-.5)*24*t,(i%2?-5:a)-12*t*r(),(2+r()*4)*(1-t),p)
    }).join("")}</g>`),
]
