import { vi } from "vitest"
import { readFileSync } from "node:fs"
import { createHash } from "node:crypto"
import { music, tracks, themeTracks, s25 } from "../../src/game/systems/Audio/MusicCatalog"
import { adventureCatalog } from "../../src/game/systems/Audio/AdventureMusicCatalog"
import { AudioMixer } from "../../src/game/systems/Audio/AudioMixer"
import { MusicDirector } from "../../src/game/systems/Audio/MusicDirector"
import { MusicLoader } from "../../src/game/systems/Audio/MusicLoader"

export function regionalFixture(){
    const f=fixture()
    const files=s25.flatMap(k=>music[k].chunks.map(b=>({name:b.file.slice(6),size:b.bytes} as File)))
    if(!adventureCatalog.attach(files)) throw Error("Incomplete take")
    const load=MusicLoader.prototype.load
    vi.spyOn(MusicLoader.prototype,"load").mockImplementation(async function(this:MusicLoader,b,signal){
        if(!adventureCatalog.file(b.file)) return load.call(this,b,signal)
        return {buffer:{duration:b.frames/44100} as AudioBuffer,offset:b.pad/44100}
    })
    return f
}

export const settle = async () => {
    for (let i=0;i<25;i++) await Promise.resolve()
}

export function thematicFixture(){
    const f=fixture()
    const mixer=new AudioMixer(f.ctx,f.ctx.destination,vi.fn())
    const player=new MusicDirector(mixer)
    const files=themeTracks.flatMap(k=>music[k].chunks.map(b=>({name:b.file.split("/").pop(),size:b.bytes} as File)))
    if(!adventureCatalog.attach(files)) throw Error("missing private score")
    const load=vi.spyOn(MusicLoader.prototype,"load").mockImplementation(async block=>({
        buffer:{duration:(block.frames+2*block.pad)/44100} as AudioBuffer,offset:block.pad/44100,
    }))
    return {...f,player,load,mixer}
}
export function fixture() {
    const node = () => ({connect:vi.fn(),disconnect:vi.fn()})
    const gain = () => ({value:1,setValueAtTime:vi.fn(),linearRampToValueAtTime:vi.fn(),cancelScheduledValues:vi.fn(),setTargetAtTime:vi.fn()})
    const sources: {start:ReturnType<typeof vi.fn>,stop:ReturnType<typeof vi.fn>,onended?:()=>void}[] = []
    const blocks = tracks.flatMap(key=>music[key].chunks)
    vi.stubGlobal("crypto",undefined)
    const fetch = vi.fn(async (url:string) => {
        const bytes = readFileSync("public/"+url.split("?")[0])
        return {ok:true,arrayBuffer:async()=>Uint8Array.from(bytes).buffer}
    })
    vi.stubGlobal("fetch",fetch)
    const context = Object.assign(new EventTarget(),{
        currentTime:0,state:"running",destination:node(),close:vi.fn(async()=>{}),resume:vi.fn(async()=>{}),
        createGain:vi.fn(()=>({...node(),gain:gain()})),
        createDynamicsCompressor:()=>({...node(),knee:gain(),ratio:gain(),threshold:gain(),release:gain(),attack:gain()}),
        createBufferSource:()=>{
            const source = {...node(),start:vi.fn(),stop:vi.fn()}
            sources.push(source)
            return source
        },
        decodeAudioData:vi.fn(async(bytes:ArrayBuffer)=>{
            const hash=createHash("sha256").update(new Uint8Array(bytes)).digest("hex")
            const block=blocks.find(b=>b.hash===hash)!
            return {duration:(block.frames+2*block.pad)/44100}
        })
    })
    const ctx=context as unknown as AudioContext
    return {sources,context,fetch,ctx}
}
