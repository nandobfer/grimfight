import blocks from "./MusicBlocks.json" with { type: "json" }
import adventure from "./AdventureBlocks.json" with { type: "json" }
import takes from "./TowerBlocks.json" with { type: "json" }
import themes from "./S25Blocks.json" with { type: "json" }

export const towerTitles = {
    before: "Before the Battle", tower: "The Endless Tower", ascent: "Ascension",
    breath: "The Last Breath", steel: "Aço e Sangue", lastStand: "Até o Último Homem",
}
export type TowerTrack = keyof typeof towerTitles
type Regional = keyof typeof themes
export type Track = keyof typeof blocks | keyof typeof adventure | TowerTrack | Regional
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
// Only add a title after explicit clearance for this recording and these terms.
const licensed = new Set<Regional>()
export const s25 = Object.keys(themes) as Regional[]
function regionalScore(key:Regional) {
    const boss=key==="nightLord" || key==="awakening"
    const distributable=licensed.has(key)
    return {...common,...themes[key],pack:"s25",title:themes[key].source.titulo,
        screen:boss?"boss":"region",fade:boss ? .8 : 1.5,author:"Sete Mundos V3 · Dndicas",
        recipe:"scripts/music-rig/s25.py",distributable,terms:distributable?common.terms:"private",
        license:distributable?common.license:"pending"}
}
const regional=Object.fromEntries(s25.map(key=>[key,regionalScore(key)])) as Record<Regional,ReturnType<typeof regionalScore>>
export const music={...menu,...adventureScores,...tower,...regional}
export const tracks = (Object.keys(music) as Track[]).filter(key=>music[key].distributable || (towerAvailable && music[key].screen==="tower"))
export const musicPaths = tracks.filter(k=>music[k].distributable).flatMap(key => music[key].chunks.map(b => b.file))

// Species themes are shared by the modes; each mode supplies its own fallback.
export const bossThemes: ReadonlyMap<string,Track> = new Map([["skeleton_king","king"],["lich","nightLord"],["devourer","awakening"]])
export function bossMusic(species:string, themes=bossThemes, fallback:Track="lastStand"):Track {
    return themes.get(species) ?? fallback
}
