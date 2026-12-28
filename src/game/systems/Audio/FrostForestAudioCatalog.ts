import type { SoundDefinition } from "./AudioCatalog"

export const forestPack = "gelo-mata-13"
export const strikes13 = {
    "glacial-hammer":"Guardião Glacial · Martelo Glacial",
    "ice-galleries":"Guardião Glacial · Galerias de Gelo",
    "crystal-prison":"Guardião Glacial · Prisão Cristalina",
    "winter-sentence":"Guardião Glacial · Sentença Invernal",
    crush:"Ent Ancestral · Esmagamento",
    "creeping-roots":"Ent Ancestral · Raízes Rastejantes",
    entangle:"Ent Ancestral · Emaranhado",
    "forest-wrath":"Ent Ancestral · Ira da Floresta",
}
export type Strike13 = keyof typeof strikes13
export const isStrike13 = (id?:string):id is Strike13 => !!id && Object.prototype.hasOwnProperty.call(strikes13,id)
export const beasts = {
    ice_elemental:"Elemental de Gelo", glacial_guardian:"Guardião Glacial",
    forest_wolf:"Lobo", forest_spider:"Aranha", ancient_ent:"Ent Ancestral",
}
export const commons13 = {ice_elemental:"Ruptura",forest_wolf:"Bote",forest_spider:"Teia"}
export type Common13 = keyof typeof commons13
export const common13 = (name:string):name is Common13 => Object.prototype.hasOwnProperty.call(commons13,name)
export type Region = "ice"|"wood"
const regions = {ice:"Catedral Congelada",wood:"Floresta Esquecida"}
type Beast = keyof typeof beasts
type Key = `${Strike13}-${"warning"|"build"|"burst"|"tail"}` |
    `${Region}-${"bed"|"near"|"fight"|"detail"|"far"|"step"|"presence"|"rage"}` |
    `${"step"|"fall"|"bite"|"hurt"}-${Beast}` | `${"warn"|"land"}-${Common13}` |
    `${"web"|"root"}-hold`
export const forestSounds = {} as Record<Key,SoundDefinition>
function add(key:Key,title:string,duration:number,gain:number,priority:number,ambient=false,loop=false,spatial=true,groupMs=0){
    forestSounds[key]={pack:forestPack,title,duration,gain,priority,spatial,groupMs,
        channel:ambient?"ambient":"combat",mode:loop?"persistent":"instant",limit:loop&&ambient?1:3,
        impact:0,loopMargin:loop?.1:undefined,files:["a","b","c"].map(v=>`audio/${forestPack}/${key}-${v}.mp3`)}
}
for(const r of Object.keys(regions) as Region[]){
    const t=regions[r]+" · ", ice=r==="ice"
    add(`${r}-bed`,t+(ice?"Vento na nave":"Copas"),9,.26,3,true,true,false)
    add(`${r}-near`,t+(ice?"Corrente fria":"Folhagem"),5,.31,3,true,true)
    add(`${r}-fight`,t+"Pressão",6,.2,3,true,true,false)
    add(`${r}-detail`,t+(ice?"Fissura":"Galhos"),1,.31,4,true)
    add(`${r}-far`,t+(ice?"Ecos":"Fauna distante"),1.7,.27,4,true)
    add(`${r}-presence`,t+"Aproximação",.83,.42,4,true)
    add(`${r}-step`,t+"Passos",.35,.33,3,false,false,true,105)
    add(`${r}-rage`,(ice?"Guardião Glacial":"Ent Ancestral")+" · Fúria",1.2,.8,2)
}
for(const id of Object.keys(strikes13) as Strike13[]){
    const t=strikes13[id]+" · "
    add(`${id}-warning`,t+"Aviso",.32,1,1)
    add(`${id}-build`,t+"Preparação",.86,.44,2)
    add(`${id}-burst`,t+"Impacto",.48,.85,2)
    add(`${id}-tail`,t+"Dissipação",.91,.31,3)
}
for(const id of Object.keys(beasts) as Beast[]){
    const t=beasts[id]+" · "
    add(`step-${id}`,t+"Movimento",.35,.29,4,false,false,true,135)
    add(`bite-${id}`,t+"Ataque",.4,.57,3,false,false,true,75)
    add(`hurt-${id}`,t+"Reação",.32,.54,3,false,false,true,76)
    add(`fall-${id}`,t+"Morte",1,.74,2,false,false,true,85)
    if(common13(id)){
        add(`warn-${id}`,t+commons13[id]+" · Aviso",.48,.83,2)
        add(`land-${id}`,t+commons13[id]+" · Resolução",.53,.68,2)
    }
}
add("web-hold","Aranha · Teia · Sustentação",1.1,.34,3,false,true)
add("root-hold","Ent Ancestral · Emaranhado · Sustentação",1.1,.37,3,false,true)
