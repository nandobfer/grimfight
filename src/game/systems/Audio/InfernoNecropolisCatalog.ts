import type { SoundDefinition } from "./AudioCatalog"

export const underworldPack = "inferno-necropole-14"
export const underworldNames = {
    "abyss-claw":"Garra do Abismo", "hell-charge":"Investida Infernal", magma:"Erupção Magmática", volcano:"Ira Vulcânica",
    "death-touch":"Toque da Morte", seal:"Selo Funerário", procession:"Cortejo dos Mortos", judgment:"Julgamento das Almas",
}
export type UnderworldStrike = keyof typeof underworldNames
export const underworldStrikeIds = Object.keys(underworldNames) as UnderworldStrike[]
export const infernal = new Set<UnderworldStrike>(["abyss-claw","hell-charge","magma","volcano"])
export const phases14 = ["warning","build","burst","tail"] as const
type Phase = typeof phases14[number]
const phases:Record<Phase,[string,number,number,number]> = {
    warning:["Aviso",.36,1.06,1], build:["Preparação",.82,.38,2],
    burst:["Impacto",.56,.8,2], tail:["Dissipação",.98,.27,3],
}
function cue(key:string,title:string,duration:number,gain:number,priority=3,ambient=false,loop=false,spatial=true):SoundDefinition {
    return {pack:underworldPack,title,duration,gain,priority,spatial,channel:ambient?"ambient":"combat",
        mode:loop?"persistent":"instant",loopMargin:loop?.1:undefined,impact:0,limit:loop?1:2,
        groupMs:ambient?300:key.endsWith("-warning")?0:95,
        files:["a","b","c"].map(v=>`audio/${underworldPack}/${key}-${v}.mp3`)}
}
const strikes={} as Record<`${UnderworldStrike}-${Phase}`,SoundDefinition>
for(const id of underworldStrikeIds) for(const phase of phases14){
    const [label,duration,gain,priority]=phases[phase]
    const key=`${id}-${phase}` as const
    const boss=infernal.has(id)?"Trono Infernal · Arquidemônio":"Necrópole · Lich"
    strikes[key]=cue(key,`${boss} · ${underworldNames[id]} · ${label}`,duration,gain,priority)
}
const ambient = {
    caldera:["Trono Infernal · Fornalha",8,.26], lavaBank:["Trono Infernal · Lava e fogo",5,.42],
    heatWave:["Trono Infernal · Confronto",6,.21], cinders:["Trono Infernal · Brasas",.79,.3],
    fissure:["Trono Infernal · Fratura",1.22,.34], hotPresence:["Trono Infernal · Presença",.96,.33],
    cryptAir:["Necrópole · Cripta",9,.26], haunting:["Necrópole · Espíritos",6,.36],
    vigil:["Necrópole · Confronto",6,.22], debris:["Necrópole · Fragmentos",.92,.29],
    cryptEcho:["Necrópole · Eco",1.67,.31], coldPresence:["Necrópole · Presença",1.16,.33],
} as const
const beds=new Set(["caldera","heatWave","cryptAir","vigil"])
const loops=new Set([...beds,"lavaBank","haunting"])
const layers={} as Record<keyof typeof ambient,SoundDefinition>
for(const key of Object.keys(ambient) as (keyof typeof ambient)[]){
    const [title,duration,gain]=ambient[key]
    const persistent=loops.has(key)
    layers[key]=cue(key,title,duration,gain,persistent?3:4,true,persistent,!beds.has(key))
}
export const species14 = {
    infernal_brute:{label:"Trono Infernal · Bruto Infernal",step:"stepBrute",attack:"bruteSwing",reaction:"bruteHit",death:"fallBrute",effects:["hammerLift","hammerBreak"]},
    archdemon:{label:"Trono Infernal · Arquidemônio",step:"stepDemon",attack:"demonClaw",reaction:"demonHit",death:"fallDemon",effects:["demonRage"]},
    wraith:{label:"Necrópole · Espectro",step:"stepWraith",attack:"wraithBolt",reaction:"wraithHit",death:"fallWraith",effects:["spectralDraw","spectralBurst","spectralReturn"]},
    lich:{label:"Necrópole · Lich",step:"stepLich",attack:"lichStaff",reaction:"lichHit",death:"fallLich",effects:["lichRage","lichGuard"]},
} as const
type Species = typeof species14[keyof typeof species14]
type Native = Species["step"|"attack"|"reaction"|"death"]
const native={} as Record<Native,SoundDefinition>
for(const s of Object.values(species14)){
    native[s.step]=cue(s.step,s.label+" · Movimento",.38,.28,4)
    native[s.attack]=cue(s.attack,s.label+" · Ataque",.48,.64)
    native[s.reaction]=cue(s.reaction,s.label+" · Reação",.35,.56)
    native[s.death]=cue(s.death,s.label+" · Morte",1.17,.64)
}
export const underworldSounds={
    ...layers,...native,...strikes,
    ashStep:cue("ashStep","Trono Infernal · Passos nas cinzas",.36,.32,4),
    cryptStep:cue("cryptStep","Necrópole · Passos em lajes",.42,.31,4),
    hammerLift:cue("hammerLift","Marreta Vulcânica · Preparação",.75,.54,2),
    hammerBreak:cue("hammerBreak","Marreta Vulcânica · Ruptura",.69,.74,2),
    spectralDraw:cue("spectralDraw","Drenagem Espectral · Preparação",.77,.54,2),
    spectralBurst:cue("spectralBurst","Drenagem Espectral · Ruptura",.65,.67,2),
    spectralReturn:cue("spectralReturn","Drenagem Espectral · Retorno",.57,.37),
    lichGuard:cue("lichGuard","Lich · Invocação de guarda",.86,.4),
    demonRage:cue("demonRage","Arquidemônio · Fúria",1.31,.75,2),
    lichRage:cue("lichRage","Lich · Fúria",1.38,.7,2),
}
