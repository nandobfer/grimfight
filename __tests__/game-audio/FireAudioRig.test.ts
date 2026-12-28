import {readFileSync} from "node:fs"
import {createHash} from "node:crypto"
import {it,expect} from "vitest"
import {audioPaths,sounds,Variations} from "../../src/game/systems/Audio/AudioCatalog"
import {fireKeys,firePack,fireSounds} from "../../src/game/systems/Audio/FireAudioCatalog"

it.each([[firePack,39],["piloto-01",45]] as const)("confere cada MP3 e sua matriz registrada em %s",(pack,count)=>{
    const hashes=JSON.parse(readFileSync(`assets-src/audio/packages/${pack}/sources.json`,"utf8"))
    const paths=audioPaths.filter(p=>p.startsWith(`audio/${pack}/`))
    expect(paths).toHaveLength(count)
    const unique=new Set<string>()
    for(const p of paths){
        const ref=hashes[p.split("/").pop()!.slice(0,-4)]
        expect(createHash("sha256").update(readFileSync(`public/assets/${p}`)).digest("hex")).toBe(ref.mp3)
        expect(ref.wav).toMatch(/^[a-f0-9]{64}$/)
        unique.add(ref.mp3)
    }
    expect(unique.size).toBe(count)
})
it("três alternativas por manifestação e rotação após reprodução",()=>{
    const v=new Variations()
    expect(fireKeys).toHaveLength(13)
    for(const k of fireKeys){
        expect(sounds[k]).toBe(fireSounds[k])
        expect(v.candidates(k)).toHaveLength(3)
        for(const path of sounds[k].files){
            expect(v.candidates(k)[0]).toBe(path)
            v.played(k,path)
            expect(v.candidates(k)).not.toContain(path)
        }
    }
})
