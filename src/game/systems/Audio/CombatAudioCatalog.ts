import type { SoundDefinition } from "./AudioCatalog"

export const weapons = {
    sword:"Espada", axe:"Machado", knife:"Adaga", katana:"Katana", hammer:"Martelo",
    bow:"Arco", crossbow:"Besta", throw:"Arremesso", staff:"Cajado", fist:"Punho",
    claw:"Garra", bite:"Mordida", spirit:"Apêndice espectral",
}
export type Weapon = keyof typeof weapons
export const surfaces = { flesh:"Corpo", metal:"Metal", wood:"Madeira", stone:"Pedra", bone:"Osso" }
export type Surface = keyof typeof surfaces
const responses = {
    absorb:"Absorção", breach:"Absorção parcial", evade:"Esquiva", drain:"Roubo de vida",
    root:"Raízes", web:"Teia", pull:"Tração", fade:"Dissipação", pulse:"Cura periódica",
    crumble:"Morte · fragmentação", vanish:"Morte · espectral", cloud:"Frasco e bolha · ruptura",
}
type Movement = `ready-${Weapon}` | `release-${Exclude<Weapon,"bow"|"sword">}`
export type Contact = `${"hit"|"critical"}-${"cut"|"pierce"|"crush"|"arcane"}-${Surface}`
type CombatCue = Movement | Contact | keyof typeof responses
export const combatSounds = {} as Record<CombatCue,SoundDefinition>
function define(key:CombatCue,title:string,duration:number,gain:number,groupMs=90,priority=3){
    const pack="combate-universal-01"
    combatSounds[key]={pack,title,duration,gain,groupMs,priority,limit:3,mode:"instant",channel:"combat",
        spatial:true,impact:0,files:["a","b","c"].map(v=>`audio/${pack}/${key}-${v}.mp3`)}
}
for(const w of Object.keys(weapons) as Weapon[]){
    define(`ready-${w}`,`${weapons[w]} · preparação`,.18,.29,130,4)
    if(w!=="bow" && w!=="sword") define(`release-${w}`,`${weapons[w]} · execução`,.32,.48)
}
for(const m of Object.keys(surfaces) as Surface[]){
    const actions={cut:"Corte",pierce:"Perfuração",crush:"Pancada",arcane:"Magia"}
    for(const a of Object.keys(actions) as (keyof typeof actions)[]){
        const title=`${actions[a]} · ${surfaces[m]}`
        define(`hit-${a}-${m}`,title,.38,.64)
        define(`critical-${a}-${m}`,`Crítico · ${title}`,.48,.8,95,2)
    }
}
for(const key of Object.keys(responses) as (keyof typeof responses)[]){
    const death=key==="crumble"||key==="vanish"
    const recurring=key==="pulse"||key==="drain"
    define(key,responses[key],death ? .95 : .46,recurring ? .42 : .67,recurring?850:110,recurring?3:2)
}
