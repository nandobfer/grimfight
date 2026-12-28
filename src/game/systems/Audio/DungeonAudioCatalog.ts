import type { SoundDefinition } from "./AudioCatalog"

export const dungeonPack = "dark-dungeon-01"
function cue(key:string, title:string, duration:number, gain:number, priority=4, ambient=false, loop=false, spatial=true):SoundDefinition {
    return {pack:dungeonPack,title, duration, gain, priority, spatial, loopMargin:loop?.1:undefined,
        channel:ambient?"ambient":"combat", mode:loop?"persistent":"instant",
        files:["a","b","c"].map(v=>`audio/${dungeonPack}/${key}-${v}.mp3`),
        impact:0, limit:loop?1:2, groupMs:ambient?300:key==="stoneStep"?95:0}
}
export const royalNames = {
    "royal-strike":"Golpe real",
    "royal-decree":"Decreto do Rei",
    "unholy-grave":"Sepultura profana",
    "royal-execution":"Execução real",
}
export type Royal = keyof typeof royalNames
export function royal(id?:string):id is Royal {
    return !!id && Object.prototype.hasOwnProperty.call(royalNames,id)
}
const phases = {
    warning:["Aviso",.31,1.1,1], build:["Preparação",.78,.42,2],
    burst:["Impacto",.48,.86,2], tail:["Dissipação",.94,.32,3],
} as const
const strikes = {} as Record<`${Royal}-${keyof typeof phases}`,SoundDefinition>
for(const id of Object.keys(royalNames) as Royal[]) for(const phase of Object.keys(phases) as (keyof typeof phases)[]){
    const [label,duration,gain,priority]=phases[phase]
    const key=`${id}-${phase}` as const
    strikes[key]=cue(key,`Rei Esqueleto · ${royalNames[id]} · ${label}`,duration,gain,priority)
}
export const dungeonSounds = {
    cavern:cue("cavern","Masmorra · Vento subterrâneo",9,.29,3,true,true,false),
    tension:cue("tension","Masmorra · Pressão de confronto",6,.19,3,true,true,false),
    embers:cue("embers","Masmorra · Fogo próximo",5,.51,3,true,true),
    drip:cue("drip","Masmorra · Goteira",1.2,.41,4,true),
    chains:cue("chains","Masmorra · Correntes",1.52,.32,4,true),
    stoneStep:cue("stoneStep","Masmorra · Passos em pedra",.36,.35),
    presence:cue("presence","Masmorra · Presença próxima",.85,.36,4,true),
    kingRage:cue("kingRage","Rei Esqueleto · Fúria",1.35,.75,2),
    ...strikes,
}
