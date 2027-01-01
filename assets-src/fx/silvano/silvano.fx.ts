import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { leaf,nature,pollen } from "../parts/nature.ts"

const loop={count:12,fps:18,loop:true,phases:[["glow",0] as const]}
const pulse=(t:number)=>Math.sin(Math.PI*2*t)
export const silvanoFx:FxRigDefinition[]=[
    {...nature,id:"nature-bolt",seed:264,width:80,height:40,anchor:{x:.7,y:.5},orientation:"right",
        clip:{...loop,phases:[["flight",0]]},layers:[
            {id:"branches",draw:t=>[-1,1].map(s=>`<path d="M-50 0Q-22 ${s*(12+pulse(t)*3)} 5 0Q-24 ${s*5} -50 0" fill="url(#blade)"/>`).join("")},
            {id:"bud",draw:(t,random)=>`<circle r="17" fill="url(#dew)"/>`+leaf(-9,0,82+pulse(t)*8,1.65)+leaf(-24,0,53+random()*4,1)+leaf(-27,0,116+random()*4,1)}
        ]},
    {...nature,id:"pack-call",seed:265,width:144,height:144,
        clip:{count:14,fps:22,loop:false,phases:[["wave",0]]},layers:[
            {id:"wave",draw:t=>`<circle r="${8+t*54}" stroke="#afff74" stroke-width="${6-5*t}" opacity="${1-t}" fill="url(#vapor)"/>`},
            {id:"leaves",draw:t=>Array.from({length:12},(_,i)=>`<g transform="rotate(${i*30+80*t})" opacity="${1-t*t}">${leaf(0,-8-46*t,45,1)}</g>`).join("")},
            pollen(36,65)
        ]},
    {...nature,id:"pack-fury",seed:266,width:80,height:80,clip:{...loop,phases:[["aura",0]]},layers:[
        {id:"spiral",draw:t=>`<ellipse cy="17" rx="${26+pulse(t)}" ry="9" stroke="#9eff54" stroke-width="2" fill="url(#vapor)"/>`+
            [-1,1].map(s=>leaf(s*24,6+pulse(t)*5,s*25,.9)).join("")},pollen(24,48)
    ]},
    {...nature,id:"wild-grief",seed:267,width:80,height:80,clip:{...loop,phases:[["marks",0]]},layers:[
        {id:"runes",draw:(t,random)=>`<g opacity="${.83+.16*pulse(t)}" fill="#f32e27" stroke="#ffa06d" stroke-width="${.75+random()*.1}">`+
            [-1,1].map(s=>`<path transform="scale(${s} 1)" d="M0 24L20 15 31 -9 30 10 22 23 6 28Z M13 -14L20 -29 18 -13 24 -22 19 -5Z"/>`).join("")+"</g>"}
    ]},
    {...nature,id:"raven-dive",seed:268,width:96,height:96,clip:{count:10,fps:26,loop:false,phases:[["impact",0]]},layers:[
        {id:"claws",draw:t=>[-1,0,1].map(i=>`<path opacity="${1-t*t}" transform="translate(${i*10} ${t*10-4})" d="M-23 32Q13 7 19 -31Q5 4 -23 32" fill="#c4fffa" stroke="#756edc" stroke-width="2"/>`).join("")},
        {id:"feathers",draw:(t,random)=>Array.from({length:8},(_,i)=>`<path opacity="${1-t}" transform="rotate(${45*i+30*t+random()*4-2}) translate(0 ${-8-23*t})" d="M0 0Q-9 -1 -3 -13L2 -8 -1 -6 4 -5Z" fill="#26345d" stroke="#9aafff"/>`).join("")}
    ]}
]
