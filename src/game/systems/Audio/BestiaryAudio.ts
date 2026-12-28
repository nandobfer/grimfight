import { animal, thematic } from "./FrostForestAudio"
import { nativeSpecies } from "./InfernoNecropolisAudio"
import { species14 } from "./InfernoNecropolisCatalog"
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
export function signature(name: string) {
    return animal(name) ?? bestiary.get(name as MonsterName) ?? nativeSpecies(name)
}

export function reaction(name: string, crit: boolean): Cue | undefined {
    const beast=animal(name)
    if(beast)return beast.reaction
    if (name === "slime") return crit ? "gelCrit" : "gelHit"
    if (name === "demonic" && !crit) return "ashHit"
    return nativeSpecies(name)?.reaction
}

export const bestiaryContacts = new Set<Cue>(["gelHit","gelCrit","ashHit","rotBite","shadeHit","boneSlam","piercingHit"])
for(const species of Object.values(species14))bestiaryContacts.add(species.reaction)
export const scopedCues = new Set<Cue>(["snowWarning","pumpkinFuse","soulLink","soulSip","soulReturn","hammerLift","spectralDraw"])
for(const s of thematic.values()){
    bestiaryContacts.add(s.reaction)
    if(s.effects.length)scopedCues.add(s.effects[0])
}
