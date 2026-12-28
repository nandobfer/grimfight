import type { Cue } from "./AudioCatalog"

const profiles = {
    "dark-dungeon": {bed:"cavern",source:"embers",battle:"tension",step:"stoneStep",presence:"presence",details:["drip","chains"],duck:.58},
    "infernal-throne": {bed:"caldera",source:"lavaBank",battle:"heatWave",step:"ashStep",presence:"hotPresence",details:["cinders","fissure"],duck:.63},
    necropolis: {bed:"cryptAir",source:"haunting",battle:"vigil",step:"cryptStep",presence:"coldPresence",details:["debris","cryptEcho"],duck:.52},
    "celestial-temple": {bed:"temple-air",source:"temple-near",battle:"temple-fight",step:"temple-walk",presence:"temple-approach",details:["temple-echo","temple-dust"],duck:.58},
    "abyssal-void": {bed:"abyss-air",source:"abyss-near",battle:"abyss-fight",step:"abyss-walk",presence:"abyss-approach",details:["abyss-echo","abyss-dust"],duck:.58},
} as const satisfies Record<string,{bed:Cue;source:Cue;battle:Cue;step:Cue;presence:Cue;details:readonly Cue[];duck:number}>
export function dungeonProfile(theme:string){
    return Object.prototype.hasOwnProperty.call(profiles,theme)?profiles[theme as keyof typeof profiles]:undefined
}
