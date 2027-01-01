import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { crown, motes } from "../parts/divine-fervor.ts"

// The opening seven samples are sought once. Only the nimbus loops.
export const divineFervor:FxRigDefinition={
    id:"divine-fervor",seed:268,width:72,height:160,resolution:2,
    orientation:"radial",anchor:{x:.5,y:.65},palette:{light:"#fffac0",gold:"#ffc03c"},
    clip:{fps:20,count:27,loop:false,phases:[["prayer",0],["halo",7/27]]},
    defs:()=>`<linearGradient id="shaft" x2="0" y2="1"><stop stop-color="#fffcd0" stop-opacity="0"/><stop offset=".65" stop-color="#fff8a2"/><stop offset="1" stop-color="#ffae15" stop-opacity="0"/></linearGradient>`,
    layers:[
        {id:"shaft",opacity:[[0,.3],[.12,1],[7/27,0]],draw:()=>`<path fill="url(#shaft)" d="M-7 -100H7L21 44H-21Z M-2 -98H2L6 48H-6Z"/>`},
        {id:"halo",opacity:[[0,0],[.18,1]],draw:crown},
        {id:"sparks",draw:motes},
    ],
}
