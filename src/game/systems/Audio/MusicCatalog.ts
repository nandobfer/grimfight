import blocks from "./MusicBlocks.json" with { type: "json" }
import adventure from "./AdventureBlocks.json" with { type: "json" }
import takes from "./TowerBlocks.json" with { type: "json" }
import themes from "./ThemeBlocks.json" with { type: "json" }
import s26Blocks from "./S26Blocks.json" with { type: "json" }
import regionalTakes from "./S25Blocks.json" with { type: "json" }

export const towerTitles = {
    before: "Before the Battle", tower: "The Endless Tower", ascent: "Ascension",
    breath: "The Last Breath", steel: "Aço e Sangue", lastStand: "Até o Último Homem",
}
export type TowerTrack = keyof typeof towerTitles
export type ThemeTrack = keyof typeof themes | keyof typeof s26Blocks
type Regional = keyof typeof regionalTakes
export type Track = keyof typeof blocks | keyof typeof adventure | TowerTrack | ThemeTrack | Regional
export type Block = typeof blocks.grimfight.chunks[number]
declare const __PRIVATE_TOWER__: boolean
// D9: change only after the owner clears both the music and its terms.
const approved = false
export const towerAvailable = approved || (typeof __PRIVATE_TOWER__ !== "undefined" && __PRIVATE_TOWER__)
const common = {
    revision: 1, pack: "s21", author: "Astra", license: "LICENSE-MUSIC", terms: "CC-BY-4.0",
    format: "audio/mpeg", channels: 2, distributable: true,
    instruments: "VSCO 2 CE (CC0 1.0) + síntese", entry: 0, gain: 1, fade: 1.2,
}
const adventureScores = {
    flight: {...common,...adventure.flight,pack:"s23",title:"No Way Back",screen:"adventure",fade:1.2,
        recipe:"assets-src/audio/music/no-way-back.py"},
    king: {...common,...adventure.king,pack:"s23",title:"King of the Dead",screen:"boss",fade:.8,
        recipe:"assets-src/audio/music/king-of-the-dead.py"},
    steps: {...common,...adventure.steps,pack:"s23",title:"Passos na Escuridão",screen:"adventure",fade:2.5,
        recipe:"scripts/music-rig/adventure.py",author:"Sete Mundos V3 · Dndicas",license:"pending",distributable:false,terms:"private"},
}
const menu = {
    grimfight: { ...common, ...blocks.grimfight, title: "Grimfight", screen: "menu", lufs: -18.7, peak: -5.7,
        recipe:"assets-src/audio/music/grimfight.py", markers:[0,864733,1828100,2763868,3500769,4724115,5243996,6629407] },
    gathering: { ...common, ...blocks.gathering, title: "The Gathering", screen: "selection", lufs: -18.8, peak: -5.7,
        recipe:"assets-src/audio/music/gathering.py", markers:[0,451810,1281927,2064009,3008672,4129410,4951986] },
}
const keys = Object.keys(towerTitles) as TowerTrack[]
const recipes = {before:"before-the-battle",tower:"the-endless-tower",ascent:"ascension",breath:"the-last-breath"}
function towerScore(key:TowerTrack) {
    const recipe=key==="steel" || key==="lastStand" ? "scripts/music-rig/tower.py" : `assets-src/audio/music/${recipes[key]}.py`
    return {...common,...takes[key],title:towerTitles[key],pack:"s22",screen:"tower",recipe,
        distributable:approved,terms:approved?common.terms:"private",
        fade:key==="ascent" || key==="breath" ? .14 : .65, markers:[0]}
}
const tower=Object.fromEntries(keys.map(key=>[key,towerScore(key)])) as Record<TowerTrack,ReturnType<typeof towerScore>>
// Add an individual clearance only after documenting the recording's terms and credit.
const clearances:Partial<Record<ThemeTrack,{license:string;terms:string}>>={}
function candidate<K extends keyof typeof themes>(key:K,title:string,screen:"exploration"|"boss") {
    const clearance=clearances[key]
    return {...common,...themes[key],pack:"s24",screen,title,fade:screen==="boss" ? .75 : 1.6,
        revision:key==="wrath" ? 2 : 1,
        author:key==="wrath"?"Astra":"Sete Mundos V3 · Dndicas",
        recipe:key==="wrath"?"assets-src/audio/music/wrath-of-the-ancients.py":"scripts/music-rig/s24.py",
        distributable:!!clearance,license:clearance?.license??"pending",terms:clearance?.terms??"private"}
}
const scores = {
    grove:candidate("grove",themes.grove.source.titulo,"exploration"),
    snow:candidate("snow",themes.snow.source.titulo,"exploration"),
    frostMarch:candidate("frostMarch",themes.frostMarch.source.titulo,"boss"),
    wrath:candidate("wrath","Wrath of the Ancients","boss"),
}
function score<K extends keyof typeof s26Blocks>(key:K,screen:"boss"|"exploration",title:string,recipe?:string) {
    const permission=clearances[key]
    return {...common,...s26Blocks[key],pack:"s26",screen,title,fade:screen==="boss"?.8:1.8,
        author:recipe?"Astra":"Sete Mundos V3 · Dndicas",
        recipe:recipe?`assets-src/audio/music/${recipe}.py`:"scripts/music-rig/s26.py",
        distributable:!!permission,terms:permission?.terms??"private",license:permission?.license??"pending"}
}
const s26={
    throne:score("throne","exploration","Throne of Damnation","throne-of-damnation"),
    lord:score("lord","boss","Lord of Hell","lord-of-hell"),
    angel:score("angel","boss","The Fallen Angel","the-fallen-angel"),
    mages:score("mages","exploration",s26Blocks.mages.source.titulo),
    depths:score("depths","exploration",s26Blocks.depths.source.titulo),
    dragon:score("dragon","boss",s26Blocks.dragon.source.titulo),
}
export const themeTracks=[...Object.keys(scores),...Object.keys(s26)] as ThemeTrack[]
// The scoring brief remains independent of the runtime lookup and its fallbacks.
export const expectedBosses:ReadonlyMap<string,ThemeTrack>=new Map([
    ["ancient_ent","wrath"],["glacial_guardian","frostMarch"],
    ["archdemon","lord"],["seraph","angel"],["elder_dragon","dragon"],
])

// Only add a title after explicit clearance for this recording and these terms.
const licensed = new Set<Regional>()
export const s25 = Object.keys(regionalTakes) as Regional[]
function regionalScore(key:Regional) {
    const boss=key==="nightLord" || key==="awakening"
    const distributable=licensed.has(key)
    return {...common,...regionalTakes[key],pack:"s25",title:regionalTakes[key].source.titulo,
        screen:boss?"boss":"region",fade:boss ? .8 : 1.5,author:"Sete Mundos V3 · Dndicas",
        recipe:"scripts/music-rig/s25.py",distributable,terms:distributable?common.terms:"private",
        license:distributable?common.license:"pending"}
}
const regional=Object.fromEntries(s25.map(key=>[key,regionalScore(key)])) as Record<Regional,ReturnType<typeof regionalScore>>
export const music={...menu,...adventureScores,...tower,...scores,...s26,...regional}
export const tracks = (Object.keys(music) as Track[]).filter(key=>music[key].distributable || (towerAvailable && music[key].screen==="tower"))
export const musicPaths = tracks.filter(k=>music[k].distributable).flatMap(key => music[key].chunks.map(b => b.file))

// Species themes are shared by the modes; each mode supplies its own fallback.
export const bossThemes: ReadonlyMap<string,Track> = new Map<string,Track>([
    ["skeleton_king","king"],...expectedBosses,
    ["lich","nightLord"],["devourer","awakening"],
])
export function bossMusic(species:string, themes=bossThemes, fallback:Track="lastStand"):Track {
    return themes.get(species) ?? fallback
}
