import type { FxLayer, FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"

function clip(name: string, width: number, height: number, draw: FxLayer["draw"], loop = false): FxRigDefinition {
    return {
        id: `abel-${name}`,
        width,
        height,
        anchor: { x: 0.5, y: 0.5 },
        resolution: 2,
        seed: 271,
        orientation: "radial",
        palette: { gold: "#ffbc35", ivory: "#fff9cd", blood: "#bb1025" },
        defs: () =>
            `<radialGradient id="mist"><stop stop-color="#fff597"/><stop offset="1" stop-color="#ff9000" stop-opacity="0"/></radialGradient>`,
        clip: {
            fps: loop ? 16 : 30,
            count: 16,
            loop,
            phases: [
                [name, 0],
                ["release", 0.5],
            ],
        },
        layers: [
            {
                id: name,
                draw,
                opacity: loop
                    ? 1
                    : [
                          [0, 1],
                          [0.45, 0.95],
                          [1, 0, "smooth"],
                      ],
            },
        ],
    }
}
function radial(count:number, body:(i:number)=>string) {
    return Array.from({length:count},(_,i)=>`<g transform="rotate(${360*i/count})">${body(i)}</g>`).join("")
}
function links(length:number) {
    return Array.from({length},(_,i)=>`<ellipse cy="${i*5}" rx="${i%2?1:2.4}" ry="3.8" fill="none" stroke="#ffde71" stroke-width="1.6"/>`).join("")
}
export const abelEffects = [
    clip("grace",80,80,(t,r,p)=>radial(12,()=>`<path transform="translate(${(34-t*29)*(.7+r()*.3)})" fill="${p.ivory}" d="M-4 0L1 -2L4 0L1 2Z"/>`)),
    clip("ward",80,80,(t,r,p)=>`<circle r="${22+8*t}" fill="url(#mist)" fill-opacity=".35" stroke="${p.gold}" stroke-width="2"/>`+radial(12,i=>`<g transform="translate(${22+8*t})"><path stroke="${p.ivory}" d="M-4 0h8M2 -3v6"/>${i%2?links(2):""}</g>`)),
    clip("penance",96,96,(t,r,p)=>`<circle r="${8+26*Math.sin(t*Math.PI)}" fill="url(#mist)"/>`+radial(16,i=>i%4===0?`<g transform="rotate(45) translate(0 ${16-14*t})">${links(6)}</g>`:`<ellipse cy="${t*(16+24*r())}" rx="2" ry="4" fill="${p.blood}"/>`)),
    clip("flail",28,28,t=>`<circle r="${12+Math.cos(t*Math.PI*2)}" fill="url(#mist)"/><path stroke="#ffffdb" stroke-width="2" d="M0 -6V6M-4 -2H4"/>`,true),
    clip("faith",40,40,t=>`<circle r="${17+Math.cos(t*Math.PI*2)}" fill="url(#mist)"/><path stroke="#ffed90" stroke-width="1.8" d="M-6 -6H6M0 2V12M-4 5H4M-12 7l4 2M12 7l-4 2"/>`,true),
    clip("impact",200,200,(t,r,p)=>{
        const radius=96*Math.min(1,Math.sqrt(t*2))
        return `<circle r="${radius}" fill="url(#mist)" stroke="${p.gold}" stroke-width="3"/>`+radial(14,i=>`<path transform="scale(${radius/96})" fill="${i%2?p.ivory:p.gold}" d="M-6 0L${-9*r()} 43L-12 40L0 ${75+20*r()}L-4 51L5 55L4 0Z"/>`)+`<circle r="${38*(1-t)}" fill="url(#mist)"/>`
    }),
    clip("rise",96,112,t=>[-22,-12,12,22].map(x=>`<g transform="translate(${x} ${23-t*(82-Math.abs(x))})">${links(6)}</g>`).join("")+`<ellipse rx="26" ry="${42*t}" fill="url(#mist)"/>`),
]
