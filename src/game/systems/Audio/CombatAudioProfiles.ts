import { speciesNames, type TempleSpecies } from "./TempleAbyssAudioCatalog"
import { species14 } from "./InfernoNecropolisCatalog"
import { species16 } from "./DragonsLairCatalog"
import { bestiary } from "./BestiaryAudio"
import { thematic } from "./FrostForestAudio"
import type { beasts } from "./FrostForestAudioCatalog"
import type { Surface, Weapon } from "./CombatAudioCatalog"

export interface Profile {
    weapon?: Weapon
    surface: Surface
    flight: boolean
    death: "death" | "crumble" | "vanish" | NonNullable<ReturnType<typeof bestiary.get>>["death"] | `fall-${keyof typeof beasts | TempleSpecies}` | typeof species14[keyof typeof species14]["death"] | typeof species16[keyof typeof species16]["death"]
}
export const profiles = new Map<string, Profile>()
function assign(names:string, weapon?:Weapon, surface:Surface="flesh", flight=false, death:Profile["death"]="death"){
    for(const name of names.split(" ")) profiles.set(name,{weapon,surface,flight,death})
}
assign("luna","staff","flesh",true)
assign("pastor_bear","claw")
assign("pastor_wolf","bite")
assign("pastor_raven")
assign("silvano","staff","flesh",true)
assign("saulo dranho")
assign("uriel","axe","metal")
assign("maximus arthas lalatina godric","sword","metal")
assign("kirido kirido_dual","sword")
assign("serginho serginho_assimilated","sword")
assign("edno","fist","metal")
assign("clover statikk","sword")
assign("grok","axe")
assign("mordred lizwan sorita zairon rukia","knife")
assign("iago","katana")
assign("laherce helyna nala reno robilton","bow","flesh",true)
assign("vania cassio filomena filomena_huntress filomena_predator filomena_queen","crossbow","flesh",true)
assign("freud maricuri jacrost","throw","flesh",true)
assign("megumin jadis yue lucio rodolfo melisandre melo demonic neryssa","staff","flesh",true)
assign("chichi frank ymir","fist")
assign("dracula fandral druid_cat druid_bear zombie","claw")
assign("antonio forest_wolf forest_spider abyssal_crawler devourer drake elder_dragon","bite")
assign("banguela","bite","flesh",true)
assign("rokmora ragnaros glacial_guardian","hammer","stone",false,"crumble")
assign("silvia slime void_watcher","spirit")
assign("remulo","spirit","flesh",true,"fallGel")
assign("bolor","hammer","wood")
assign("abel","hammer","flesh")
assign("infernal_brute","hammer")
assign("skeleton","claw","bone",false,"crumble")
assign("skeleton_assassin","knife","bone",false,"crumble")
assign("skeleton_king armored_skeleton","sword","metal",false,"crumble")
assign("skeleton_archer","bow","bone",true,"crumble")
assign("skeleton_necromancer skeleton_drainer skeleton_pyromancer skeleton_cryomancer","staff","bone",true,"crumble")
assign("ice_elemental","fist","stone",false,"crumble")
assign("ancient_ent","fist","wood",false,"crumble")
assign("wraith","spirit","flesh",true,"vanish")
assign("lich","staff","bone",false,"vanish")
assign("archdemon","claw")
assign("celestial_sentinel seraph","sword","metal")
assign("solar_construct","fist","metal",false,"crumble")
assign("kobold_raider","axe")
assign("kobold_bomber","throw")
for (const [name, entry] of bestiary) profiles.get(name)!.death = entry.death
for(const [name, entry] of thematic) profiles.get(name)!.death = entry.death
for(const name of Object.keys(speciesNames) as TempleSpecies[]) profiles.get(name)!.death=`fall-${name}`
for (const [name, entry] of Object.entries({...species14,...species16})) profiles.get(name)!.death = entry.death

export function profile(u:{name:string; druidForm?:string; aspect?:string}, animation?:string):Profile {
    if(u.name==="luna" && u.aspect==="front")return {...profiles.get("luna")!,weapon:"sword",flight:false}
    if(u.name==="luna" && u.aspect==="middle")return {...profiles.get("luna")!,weapon:"bow"}
    const key=u.name==="helyna" && u.druidForm && u.druidForm!=="human" ? `druid_${u.druidForm}` : u.name
    const base=profiles.get(key) ?? profiles.get("silvia")!
    if(animation==="attacking2"){
        if(key==="druid_cat"||key==="fandral"||key==="zombie") return {...base,weapon:"bite"}
        if(key==="drake"||key==="elder_dragon") return {...base,weapon:"claw"}
    }
    return base
}
