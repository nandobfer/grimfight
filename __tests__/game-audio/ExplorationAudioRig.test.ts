import {expect,it} from "vitest"
import {createHash} from "node:crypto"
import {readFileSync} from "node:fs"
import {basename} from "node:path"
import {runtimePaths} from "../../vite/pwaInventory.mjs"
import {audioPaths,sounds} from "../../src/game/systems/Audio/AudioCatalog"
import {explorationPack,explorationSounds} from "../../src/game/systems/Audio/ExplorationAudioCatalog"

it.each(["piloto-01",explorationPack])("preserva todas as variantes e os hashes de %s",pack=>{
    const dir=`assets-src/audio/packages/${pack}`
    const hashes=JSON.parse(readFileSync(`${dir}/sources.json`,"utf8"))
    const refs=JSON.parse(readFileSync(`${dir}/conferencia.json`,"utf8"))
    const files=audioPaths.filter(f=>f.startsWith(`audio/${pack}/`))
    expect(files).toHaveLength(pack==="piloto-01"?45:48)
    const unique=new Set<string>()
    const inventory=runtimePaths("teste")
    for(const f of files){
        expect(inventory.has(`assets/${f}?v=teste`)).toBe(true)
        const key=basename(f,".mp3")
        const hash=createHash("sha256").update(readFileSync("public/assets/"+f)).digest("hex")
        expect(hash).toEqual(hashes[key].mp3)
        unique.add(hash)
        if(pack===explorationPack){
            expect(refs.mp3[key].seam).toBeLessThan(.01)
            expect(refs.mp3[key].dBTP).toBeLessThan(-1)
            expect(refs.mp3[key].lead).toBeLessThan(44100*.025)
        }
    }
    expect(unique.size).toBe(files.length)
    expect(readFileSync(`${dir}/guia.txt`,"utf8")).toContain("CC0")
})
it("apresenta todas as famílias instantâneas com A/B/C",()=>{
    for(const [key,s] of Object.entries(explorationSounds)){
        expect(sounds[key as keyof typeof sounds]).toBe(s)
        expect(s.files).toHaveLength(3)
        expect(s.mode).toBe("instant")
    }
})
