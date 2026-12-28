import { animal, thematic as frostSpecies } from "./FrostForestAudio"
import { thematic, nativeStrike, speciesNames, type TempleSpecies } from "./TempleAbyssAudioCatalog"
import { nativeSpecies } from "./InfernoNecropolisAudio"
import { species14 } from "./InfernoNecropolisCatalog"
import { species16 } from "./DragonsLairCatalog"
import type { Cue } from "./AudioCatalog"
import type { BestiaryCue } from "./BestiaryAudioCatalog"
import type { MonsterName } from "../../creature/monsters/MonsterRoster"

type Signature = {
    label: string
    step: BestiaryCue
    death: Extract<BestiaryCue, `fall${string}`> | "crumble"
    attack?: BestiaryCue
    effects: Cue[]
}

export const bestiary = new Map<MonsterName, Signature>([
    ["skeleton", { label:"Esqueleto", step:"stepBone", death:"crumble", effects:["boneSlam"] }],
    ["armored_skeleton", { label:"Esqueleto Blindado", step:"stepPlate", death:"fallPlate", effects:["plateWard"] }],
    ["skeleton_archer", { label:"Arqueiro", step:"stepWood", death:"crumble", attack:"boneBow", effects:["piercingShot","piercingHit"] }],
    ["skeleton_assassin", { label:"Assassino", step:"stepShade", death:"crumble", effects:["shadeDash","shadeHit"] }],
    ["skeleton_necromancer", { label:"Necromante", step:"stepBone", death:"fallSpirit", attack:"darkBolt", effects:["raiseBones"] }],
    ["skeleton_drainer", { label:"Drenador", step:"stepBone", death:"fallSpirit", attack:"darkBolt", effects:["soulLink","soulSip","soulReturn"] }],
    ["skeleton_pyromancer", { label:"Piromante", step:"stepBone", death:"fallSpirit", attack:"emberBolt", effects:["pumpkinFuse","pumpkinBlast"] }],
    ["skeleton_cryomancer", { label:"Criomante", step:"stepIce", death:"fallSpirit", attack:"iceCast", effects:["snowWarning","snowBlast"] }],
    ["zombie", { label:"Zumbi", step:"stepFlesh", death:"fallFlesh", effects:["rotBite","release-bite"] }],
    ["slime", { label:"Slime", step:"stepGel", death:"fallGel", attack:"gelStrike", effects:["gelHit","gelCrit","gelBloom","gelSplit"] }],
    ["demonic", { label:"Demoníaco", step:"stepAsh", death:"fallAsh", attack:"hellBolt", effects:["hellVolley","ashHit"] }],
])
const themed=new Map<string,{step:Cue;attack:Cue;death:Cue;effects:Cue[]}>()
for(const name of Object.keys(speciesNames) as TempleSpecies[]){
    themed.set(name,{
        step:`step-${name}`,attack:`attack-${name}`,death:`fall-${name}`,
        effects:nativeStrike(name)?[`${name}-warning`]:[],
    })
}
export function signature(name: string) {
    return animal(name) ?? bestiary.get(name as MonsterName) ?? themed.get(name) ?? nativeSpecies(name)
}

export function reaction(name: string, crit: boolean): Cue | undefined {
    const beast=animal(name)
    if(beast)return beast.reaction
    if(thematic(name) && !crit) return `react-${name}`
    if (name === "slime") return crit ? "gelCrit" : "gelHit"
    if (name === "demonic" && !crit) return "ashHit"
    return nativeSpecies(name)?.reaction
}

export const bestiaryContacts = new Set<Cue>(["gelHit","gelCrit","ashHit","rotBite","shadeHit","boneSlam","piercingHit"])
for(const species of Object.values({...species14,...species16}))bestiaryContacts.add(species.reaction)
export const scopedCues = new Set<Cue>(["snowWarning","pumpkinFuse","soulLink","soulSip","soulReturn","hammerLift","spectralDraw"])
for(const s of frostSpecies.values()){
    bestiaryContacts.add(s.reaction)
    if(s.effects.length)scopedCues.add(s.effects[0])
}
