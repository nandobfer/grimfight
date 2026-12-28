import type { SoundDefinition } from "./AudioCatalog"

export const templePack = "templo-abismo-15"
export const speciesNames = {
    celestial_sentinel:"Sentinela Celestial", solar_construct:"Construto Solar", seraph:"Serafim",
    abyssal_crawler:"Rastejante Abissal", void_watcher:"Observador do Vazio", devourer:"Devorador",
}
export const nativeNames = {
    celestial_sentinel:"Golpe do Zênite", solar_construct:"Raio de Aurora",
    abyssal_crawler:"Salto da Fenda", void_watcher:"Olhar da Ruína",
}
export const strikeNames = {
    ...nativeNames,
    "solar-blade":"Serafim · Lâmina Solar", "sky-aegis":"Serafim · Égide Celestial",
    "light-judgment":"Serafim · Juízo da Luz", wings:"Serafim · Asas do Julgamento",
    "void-jaws":"Devorador · Mandíbula do Vazio", gravity:"Devorador · Colapso Gravitacional",
    "void-waves":"Devorador · Ondas do Abismo", "devouring-rift":"Devorador · Ruptura Devoradora",
}
export type TempleStrike = keyof typeof strikeNames
export type TempleSpecies = keyof typeof speciesNames
export const thematic = (name:string):name is TempleSpecies => Object.prototype.hasOwnProperty.call(speciesNames,name)
export const nativeStrike = (name:string):name is keyof typeof nativeNames => Object.prototype.hasOwnProperty.call(nativeNames,name)
export const templeStrike = (id?:string):id is TempleStrike => !!id && Object.prototype.hasOwnProperty.call(strikeNames,id)
const phases = {warning:"Aviso",build:"Preparação",burst:"Impacto",tail:"Dissipação"}
const body = {step:"Movimento",attack:"Ataque",react:"Reação",fall:"Morte"}
const layers = {air:"Fundo",near:"Fonte",fight:"Confronto",echo:"Eco",dust:"Fragmentos",walk:"Passos",approach:"Presença"}
export type Realm = "temple"|"abyss"
const counters=["entries","active","load_ms","loads","announced","timely","missed","exits","residual"] as const
export type RealmMetric=`${Realm}_${typeof counters[number]}`
export const realmMetrics=counters.flatMap(k=>[`temple_${k}`,`abyss_${k}`] as const)
export function realm(theme:string):Realm|undefined {
    return theme==="celestial-temple"?"temple":theme==="abyssal-void"?"abyss":undefined
}
type Key = `${TempleStrike}-${keyof typeof phases}` | `${keyof typeof body}-${TempleSpecies}` |
    `${Realm}-${keyof typeof layers}` | "seraphRage" | "devourerRage"
export const templeSounds = {} as Record<Key,SoundDefinition>
function add(key:Key,title:string,duration:number,gain:number,priority:number,groupMs=0,ambient=false,loop=false,spatial=true){
    templeSounds[key]={pack:templePack,title,duration,gain,priority,groupMs,spatial,impact:0,limit:loop?1:3,
        channel:ambient?"ambient":"combat",mode:loop?"persistent":"instant",loopMargin:loop?.1:undefined,
        files:["a","b","c"].map(v=>`audio/${templePack}/${key}-${v}.mp3`)}
}
for(const r of ["temple","abyss"] as const){
    const title=r==="temple"?"Templo Celestial · ":"Vazio Abissal · "
    add(`${r}-air`,title+layers.air,8,.23,3,0,true,true,false)
    add(`${r}-near`,title+layers.near,5,.31,3,0,true,true)
    add(`${r}-fight`,title+layers.fight,6,.19,3,0,true,true,false)
    add(`${r}-echo`,title+layers.echo,1.6,.28,4,300,true)
    add(`${r}-dust`,title+layers.dust,1.14,.26,4,300,true)
    add(`${r}-walk`,title+layers.walk,.38,.32,4,95)
    add(`${r}-approach`,title+layers.approach,.88,.42,4,300,true)
}
for(const s of Object.keys(speciesNames) as TempleSpecies[]){
    const title=speciesNames[s]+" · "
    add(`step-${s}`,title+body.step,.41,.27,4,120)
    add(`attack-${s}`,title+body.attack,.52,.61,3,65)
    add(`react-${s}`,title+body.react,.36,.5,3,72)
    add(`fall-${s}`,title+body.fall,1.12,.66,2,100)
}
export const templeExamples:Record<string,Key[]>={}
for(const id of Object.keys(strikeNames) as TempleStrike[]){
    const title=(nativeStrike(id)?speciesNames[id]+" · ":"")+strikeNames[id]
    add(`${id}-warning`,`${title} · ${phases.warning}`,.29,.94,1)
    add(`${id}-build`,`${title} · ${phases.build}`,id==="gravity"||id==="sky-aegis"?1.55:.85,.39,2)
    add(`${id}-burst`,`${title} · ${phases.burst}`,.48,.79,2)
    add(`${id}-tail`,`${title} · ${phases.tail}`,.92,.28,3)
    templeExamples[title]=[`${id}-warning`,`${id}-build`,`${id}-burst`,`${id}-tail`]
}
add("seraphRage","Serafim · Fúria",1.32,.73,2)
add("devourerRage","Devorador · Fúria",1.32,.73,2)
