import {vi} from "vitest"
import {fixture} from "./musicFixture"
import {music,type Track} from "../../src/game/systems/Audio/MusicCatalog"
import {adventureCatalog} from "../../src/game/systems/Audio/AdventureMusicCatalog"
import {AudioMixer} from "../../src/game/systems/Audio/AudioMixer"
import {MusicDirector} from "../../src/game/systems/Audio/MusicDirector"

export const scenarios=[
    ["infernal-throne","throne","archdemon","lord"],
    ["celestial-temple","mages","seraph","angel"],
    ["dragons-lair","depths","elder_dragon","dragon"],
] as const

// Simulate a cleared take at the transport boundary without bundling any private bytes.
export function session(){
    const f=fixture()
    const blocks=Object.values(music).flatMap(t=>t.chunks)
    const durations=new WeakMap<ArrayBuffer,number>()
    vi.spyOn(adventureCatalog,"available").mockImplementation((k:Track)=>music[k].pack==="s26" || music[k].distributable)
    vi.spyOn(adventureCatalog,"file").mockReturnValue(undefined)
    f.fetch.mockImplementation(async url=>{
        const b=blocks.find(b=>url.includes(b.file))!
        const data=new ArrayBuffer(b.bytes)
        durations.set(data,(b.frames+2*b.pad)/44100)
        return {ok:true,arrayBuffer:async()=>data}
    })
    f.context.decodeAudioData.mockImplementation(async bytes=>({duration:durations.get(bytes)!}))
    const player=new MusicDirector(new AudioMixer(f.ctx,f.ctx.destination,vi.fn()))
    return {...f,player}
}
