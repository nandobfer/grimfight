import type { SoundDefinition } from "./AudioCatalog.ts"

export const explorationPack = "exploracao-17"
function cue(key:string,title:string,duration:number,gain:number,priority=3):SoundDefinition {
    return { pack:explorationPack,title,channel:key==="descend"?"interface":"combat",spatial:key!=="descend",
        duration,gain,priority,impact:0,limit:2,groupMs:90,mode:"instant",
        files:["a","b","c"].map(v=>`audio/${explorationPack}/${key}-${v}.mp3`) }
}
export const explorationSounds = {
    bridgeStep:cue("bridgeStep","Passos · Travessia",.39,.33,4),
    doorOpen:cue("doorOpen","Abrir porta",.79,.6),
    gateOpen:cue("gateOpen","Portão do chefe",1.12,.53),
    treasureOpen:cue("treasureOpen","Baú de tesouro · Brilho",.85,.38),
    fallGold:cue("fallGold","Queda · Ouro",.57,.48),
    fallCommon:cue("fallCommon","Queda · Componente comum",.38,.46,4),
    fallRare:cue("fallRare","Queda · Equipamento raro",.58,.53),
    fallRelic:cue("fallRelic","Queda · Artefato raro",.69,.54),
    fallFlask:cue("fallFlask","Queda · Poção",.41,.44),
    takeCommon:cue("takeCommon","Coleta · Componente comum",.36,.59),
    takeRare:cue("takeRare","Coleta · Equipamento raro",.53,.64),
    takeRelic:cue("takeRelic","Coleta · Artefato raro",.69,.63),
    takeFlask:cue("takeFlask","Coleta · Poção",.42,.57),
    drinkPotion:cue("drinkPotion","Consumir poção",.85,.66),
    recruitAlly:cue("recruitAlly","Recrutar aliado",1.07,.65),
    descend:cue("descend","Descer de andar",1.26,.68),
}
