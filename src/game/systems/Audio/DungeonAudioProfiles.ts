import type { Cue } from "./AudioCatalog"
import type { Region } from "./FrostForestAudioCatalog"

type Profile = {bed:Cue;source:Cue;battle:Cue;step:Cue;presence:Cue;details:readonly Cue[];duck:number;frost?:Region}
function frost(region:Region):Profile {
    return {frost:region,bed:`${region}-bed`,source:`${region}-near`,battle:`${region}-fight`,step:`${region}-step`,
        presence:`${region}-presence`,details:[`${region}-detail`,`${region}-far`],duck:.58}
}
const profiles:Record<string,Profile> = {
    "dragons-lair": {bed:"vaultAir",source:"vaultFire",battle:"vaultFight",step:"vaultStep",presence:"vaultPresence",details:["vaultHoard","vaultStone"],duck:.62},
    "dark-dungeon": {bed:"cavern",source:"embers",battle:"tension",step:"stoneStep",presence:"presence",details:["drip","chains"],duck:.58},
    "frozen-cathedral": frost("ice"),
    "forgotten-forest": frost("wood"),
    "infernal-throne": {bed:"caldera",source:"lavaBank",battle:"heatWave",step:"ashStep",presence:"hotPresence",details:["cinders","fissure"],duck:.63},
    necropolis: {bed:"cryptAir",source:"haunting",battle:"vigil",step:"cryptStep",presence:"coldPresence",details:["debris","cryptEcho"],duck:.52},
    "celestial-temple": {bed:"temple-air",source:"temple-near",battle:"temple-fight",step:"temple-walk",presence:"temple-approach",details:["temple-echo","temple-dust"],duck:.58},
    "abyssal-void": {bed:"abyss-air",source:"abyss-near",battle:"abyss-fight",step:"abyss-walk",presence:"abyss-approach",details:["abyss-echo","abyss-dust"],duck:.58},
}
export function dungeonProfile(theme:string){
    return Object.prototype.hasOwnProperty.call(profiles,theme)?profiles[theme]:undefined
}
