import type { SoundDefinition } from "./AudioCatalog"

export const lairPack = "covil-16"
export const lairBoss = {
    "dragon-bite":"Mordida Ancestral", "elder-breath":"Sopro do Ancião",
    "tail-sweep":"Varredura Caudal", "ember-rain":"Chuva de Brasas",
}
export const lairAbilities = {
    kobold_raider:"Estocada do Saqueador", drake:"Sopro de Brasas", kobold_bomber:"Carga Explosiva",
}
export const lairNames = {...lairBoss,...lairAbilities}
export type LairAttack = keyof typeof lairNames
export const lairAttack = (id?:string):id is LairAttack => !!id && Object.prototype.hasOwnProperty.call(lairNames,id)
export const lairIds = Object.keys(lairNames) as LairAttack[]
export const phases16 = ["warning","build","burst","tail"] as const
export const species16 = {
    kobold_raider:{label:"Kobold Saqueador",step:"stepRaider",attack:"raiderAxe",reaction:"raiderHit",death:"fallRaider",effects:["kobold_raider-warning"]},
    kobold_bomber:{label:"Kobold Bombardeiro",step:"stepBomber",attack:"bomberThrow",reaction:"bomberHit",death:"fallBomber",effects:["kobold_bomber-warning"]},
    drake:{label:"Dragonete",step:"stepDrake",attack:"drakeSnap",reaction:"drakeHit",death:"fallDrake",effects:["drake-warning"]},
    elder_dragon:{label:"Dragão Ancião",step:"stepElder",attack:"elderSnap",reaction:"elderHit",death:"fallElder",effects:["elderRage"]},
} as const

function cue(key:string,title:string,duration:number,gain:number,priority=3,ambient=false,loop=false,spatial=true):SoundDefinition {
    return {pack:lairPack,title:`Covil do Dragão · ${title}`,duration,gain,priority,spatial,channel:ambient?"ambient":"combat",
        mode:loop?"persistent":"instant",loopMargin:loop ? .1 : undefined,impact:0,limit:loop?1:2,
        groupMs:ambient?300:key.endsWith("-warning") || key.endsWith("-build") || key.endsWith("-burst")?0:90,
        files:["a","b","c"].map(v=>`audio/${lairPack}/${key}-${v}.mp3`)}
}
type Native = typeof species16[keyof typeof species16]
const native={} as Record<Native["step"|"attack"|"reaction"|"death"],SoundDefinition>
for(const s of Object.values(species16)){
    native[s.step]=cue(s.step,s.label+" · Movimento",.38,.28,4)
    native[s.attack]=cue(s.attack,s.label+" · Ataque",.48,.62)
    native[s.reaction]=cue(s.reaction,s.label+" · Reação",.35,.48)
    native[s.death]=cue(s.death,s.label+" · Morte",s.death==="fallElder"?2.12:1.17,.59)
}
const strikes={} as Record<`${LairAttack}-${typeof phases16[number]}`,SoundDefinition>
for(const id of lairIds){
    const label=(id in species16?species16[id as keyof typeof species16].label:"Dragão Ancião")+" · "+lairNames[id]
    strikes[`${id}-warning`]=cue(`${id}-warning`,label+" · Aviso",.36,1.04,1)
    strikes[`${id}-build`]=cue(`${id}-build`,label+" · Preparação",id==="elder-breath"?1.17:.82,.38,2)
    strikes[`${id}-burst`]=cue(`${id}-burst`,label+" · Impacto",id==="elder-breath"?1.17:.56,.74,2)
    strikes[`${id}-tail`]=cue(`${id}-tail`,label+" · Dissipação",.98,.23)
}
export const lairSounds={
    ...native,...strikes,
    elderRage:cue("elderRage","Dragão Ancião · Rugido de fúria",1.78,.46),
    vaultAir:cue("vaultAir","Câmara",8,.25,3,true,true,false),
    vaultFire:cue("vaultFire","Fogo",5,.32,3,true,true,false),
    vaultFight:cue("vaultFight","Confronto",6,.21,3,true,true,false),
    vaultStep:cue("vaultStep","Passos na rocha",.38,.31,4,true),
    vaultPresence:cue("vaultPresence","Respiração próxima",.96,.29,4,true),
    vaultHoard:cue("vaultHoard","Tesouro · metal deslizando",1.22,.35,4,true),
    vaultStone:cue("vaultStone","Fragmentos e eco",1.67,.29,4,true),
}
