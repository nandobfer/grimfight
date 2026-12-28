import {it,expect} from "vitest"
import {readFileSync} from "node:fs"
import {createHash} from "node:crypto"
import {audioPaths,sounds} from "../../src/game/systems/Audio/AudioCatalog"
import {forestPack,forestSounds} from "../../src/game/systems/Audio/FrostForestAudioCatalog"

it.each([forestPack,"piloto-01"])("hashes, variantes e inventário %s",pack=>{
    const read=(file:string)=>JSON.parse(readFileSync(`assets-src/audio/packages/${pack}/${file}.json`,"utf8"))
    const sources=read("sources"),report=read("conferencia")
    const files=audioPaths.filter(f=>f.startsWith(`audio/${pack}/`))
    expect(files.length).toBe(pack===forestPack?Object.keys(forestSounds).length*3:45)
    for(const f of files){
        const key=f.split("/").pop()!.slice(0,-4)
        expect(createHash("sha256").update(readFileSync(`public/assets/${f}`)).digest("hex")).toBe(sources[key].mp3)
    }
    if(pack!==forestPack)return
    for(const s of Object.values(report.samples))expect(s).toMatchObject({license:"CC0-1.0",author:expect.any(String)})
    for(const [key,s] of Object.entries(forestSounds)){
        expect(sounds[key as keyof typeof sounds]).toBe(s)
        expect(new Set(s.files.map(f=>{
            const id=f.split("/").pop()!.slice(0,-4)
            expect(report.mp3[id].duration).toBe(s.duration)
            if(s.loopMargin)expect(report.mp3[id].loopStart).toBe(s.loopMargin)
            return sources[id].mp3
        })).size).toBe(3)
    }
})
