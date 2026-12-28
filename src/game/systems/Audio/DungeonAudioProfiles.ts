import type { Cue } from "./AudioCatalog"
import type { Region } from "./FrostForestAudioCatalog"

type Profile = Record<"bed"|"near"|"fight"|"step"|"presence"|"detail"|"far",Cue> & {region?:Region}
function profile(region:Region):Profile {
    return {region,bed:`${region}-bed`,near:`${region}-near`,fight:`${region}-fight`,
        step:`${region}-step`,presence:`${region}-presence`,detail:`${region}-detail`,far:`${region}-far`}
}
export const environments = new Map<string,Profile>([
    ["dark-dungeon",{bed:"cavern",near:"embers",fight:"tension",step:"stoneStep",presence:"presence",detail:"drip",far:"chains"}],
    ["frozen-cathedral",profile("ice")],["forgotten-forest",profile("wood")],
])
