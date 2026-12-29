import { technique } from "./PhysicalHeroAudioCatalog"
import { heroContacts } from "./HeroAbilityAudioCatalog"
import { explorationSounds } from "./ExplorationAudioCatalog"
import { bestiaryContacts } from "./BestiaryAudio"
import type { Cue } from "./AudioCatalog"
import type { Contact, Surface, Weapon } from "./CombatAudioCatalog"
import type { ResolvedDamage } from "../../creature/components/CreatureDamage"

const action:Record<Weapon, "cut"|"crush"|"pierce"|"arcane"> = {
    sword:"cut",axe:"cut",knife:"pierce",katana:"cut",hammer:"crush",bow:"pierce",crossbow:"pierce",
    throw:"crush",staff:"arcane",fist:"crush",claw:"cut",bite:"pierce",spirit:"arcane",
}
export function release(w:Weapon):Cue {
    return w==="sword"?"slash":w==="bow"?"arrow":`release-${w}`
}
export function contact(w:Weapon,m:Surface,crit:boolean,r:Pick<ResolvedDamage,"type"|"absorbed"|"healthDamage">,specific?:Cue):Cue {
    if(r.type==="block") return "block"
    if(r.absorbed>0) return r.healthDamage>0?"breach":"absorb"
    if(specific) return specific
    if(!crit && w==="sword" && m==="metal") return "steel"
    if(!crit && w==="bow" && m==="flesh") return "arrowHit"
    const key:Contact=`${crit?"critical":"hit"}-${action[w]}-${m}`
    return key
}
export const fatal=(key:Cue)=>key==="death" || key==="crumble" || key==="vanish" || (key.startsWith("fall") && !(key in explorationSounds))
export const impact=(key:Cue)=>heroContacts.has(key)||technique(key)?.phase==="contact"||bestiaryContacts.has(key)||key.startsWith("react-")||key.startsWith("hit-")||key.startsWith("critical-")||
    ["steel","arrowHit","fireHit","absorb","breach","block","shatter","cloud","snakeBite","bubblePop","catalysis","pierceIce","snowHit","frostContact",
     "orbHit","flameSlashHit","lavaHit","fireRayHit","empowerHit"].includes(key)
