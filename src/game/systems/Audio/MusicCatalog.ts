import blocks from "./MusicBlocks.json" with { type: "json" }
import adventure from "./AdventureBlocks.json" with { type: "json" }

export type Track = keyof typeof blocks | keyof typeof adventure
export type Block = typeof blocks.grimfight.chunks[number]
const common = {
    revision: 1, pack: "s21", author: "Astra", license: "LICENSE-MUSIC", terms: "CC-BY-4.0",
    format: "audio/mpeg", channels: 2, distributable: true,
    instruments: "VSCO 2 CE (CC0 1.0) + síntese", entry: 0, gain: 1, fade: 1.2,
}
export const music = {
    flight: {...common,...adventure.flight,pack:"s23",title:"No Way Back",screen:"adventure",fade:1.2,
        recipe:"assets-src/audio/music/no-way-back.py"},
    king: {...common,...adventure.king,pack:"s23",title:"King of the Dead",screen:"boss",fade:.8,
        recipe:"assets-src/audio/music/king-of-the-dead.py"},
    steps: {...common,...adventure.steps,pack:"s23",title:"Passos na Escuridão",screen:"adventure",fade:2.5,
        recipe:"scripts/music-rig/adventure.py",author:"Sete Mundos V3 · Dndicas",license:"pending",distributable:false,terms:"private"},
    grimfight: { ...common, ...blocks.grimfight, title: "Grimfight", screen: "menu", lufs: -18.7, peak: -5.7,
        recipe:"assets-src/audio/music/grimfight.py", markers:[0,864733,1828100,2763868,3500769,4724115,5243996,6629407] },
    gathering: { ...common, ...blocks.gathering, title: "The Gathering", screen: "selection", lufs: -18.8, peak: -5.7,
        recipe:"assets-src/audio/music/gathering.py", markers:[0,451810,1281927,2064009,3008672,4129410,4951986] },
}
export const tracks = (Object.keys(music) as Track[]).filter(k=>music[k].distributable)
export const musicPaths = tracks.flatMap(key => music[key].chunks.map(b => b.file))
export const bossThemes: ReadonlyMap<string,Track> = new Map([["skeleton_king","king"]])
export function bossMusic(species:string,themes=bossThemes):Track {
    return themes.get(species) ?? "flight"
}
