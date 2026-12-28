import type { TraitCue } from "./TraitSounds"

export const manifestations: Record<string, readonly TraitCue[]> = {
    Attacker: [], Arcanist: [], Colossi: [], Swift: [], Assassin: [],
    Poisoner: [], Druid: [], Destiny: [],
    Noble: [], // gold
    Winter: [], // Freeze
    Feral: ["feralEnter","feralThreat","feralExit"],
    Deatheater: ["deathMark","deathRebirth","deathSummon"],
    Cleric: ["clericSouls"], Holy: ["holyMend"], Sniper: ["sniperEscape"],
    Sorcerer: ["sorcererEcho"], Incendiary: ["incendiaryIgnite"],
}
export const transitions: TraitCue[] = ["synergyOn","synergyUp","synergyDown","synergyOff","synergySwap"]
export type Stage = { name:string; activeStage:number }
export function stages(traits:readonly Stage[]) {
    const result=new Map<string,number>()
    for(const t of traits) if(t.activeStage>0) result.set(t.name,t.activeStage)
    return result
}
export function difference(before:ReadonlyMap<string,number>,after:ReadonlyMap<string,number>){
    let count=0, up:TraitCue|undefined, down:TraitCue|undefined
    for(const name of Object.keys(manifestations)){
        const a=before.get(name)??0,b=after.get(name)??0
        if(a===b) continue
        count++
        if(a<b) up=a?"synergyUp":up??"synergyOn"
        else down=b?down??"synergyDown":"synergyOff"
    }
    return {count,key:up && down?"synergySwap" as const:up??down}
}
