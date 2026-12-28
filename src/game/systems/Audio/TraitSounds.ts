import type { SoundDefinition } from "./AudioCatalog.ts"

export const traitPack = "sinergias-11"
function sound(key:string,title:string,duration:number,gain:number,priority=3):SoundDefinition {
    const ui=key.startsWith("synergy"), loop=key==="feralThreat"
    return { pack:traitPack,title,duration,gain,priority,channel:ui?"interface":"combat",spatial:!ui,
        files:["a","b","c"].map(v=>`audio/${traitPack}/${key}-${v}.mp3`),
        mode:loop?"persistent":"instant",impact:0,groupMs:ui?0:110,limit:loop?2:3,
        ...(loop?{loopMargin:.1}:{}) }
}
export const traitSounds={
    synergyOn:sound("synergyOn","Sinergia · ativação",.59,.64),
    synergyUp:sound("synergyUp","Sinergia · avanço",.72,.67),
    synergyDown:sound("synergyDown","Sinergia · regressão",.55,.55),
    synergyOff:sound("synergyOff","Sinergia · perda",.53,.57),
    synergySwap:sound("synergySwap","Sinergia · troca",.74,.62),
    feralEnter:sound("feralEnter","Feral · ameaça",.47,.7,2),
    feralThreat:sound("feralThreat","Feral · respiração",2.6,.16,4),
    feralExit:sound("feralExit","Feral · recuperação",.41,.37,4),
    sniperEscape:sound("sniperEscape","Sniper · evasão",.52,.73,2),
    deathMark:sound("deathMark","Deatheater · caveira",.48,.35,4),
    deathRebirth:sound("deathRebirth","Deatheater · retorno",.91,.69,2),
    deathSummon:sound("deathSummon","Deatheater · invocação de Zairon",.56,.42,4),
    clericSouls:sound("clericSouls","Cleric · almas",.83,.42,4),
    holyMend:sound("holyMend","Holy · cura",.79,.55),
    sorcererEcho:sound("sorcererEcho","Sorcerer · reconjuração",.46,.34,4),
    incendiaryIgnite:sound("incendiaryIgnite","Incendiary · ignição",.37,.34,4),
}
export type TraitCue=keyof typeof traitSounds
export const traitKeys=Object.keys(traitSounds) as TraitCue[]
export function traitCue(key:string):key is TraitCue {
    return Object.prototype.hasOwnProperty.call(traitSounds,key)
}
