import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { basename } from "node:path"
import { expect,it } from "vitest"
import { runtimePaths } from "../../vite/pwaInventory.mjs"
import { audioPaths,sounds,Variations } from "../../src/game/systems/Audio/AudioCatalog"
import { heroSounds,type HeroCue } from "../../src/game/systems/Audio/HeroAbilityAudioCatalog"
it("confere V1 e S09, cobertura, fontes CC0, emenda, duração, variantes e distribuição",()=>{
    const inventory=runtimePaths("s09")
    const refs=(pack:string,name:string)=>JSON.parse(readFileSync(`assets-src/audio/packages/${pack}/${name}.json`,"utf8"))
    const pilot=refs("piloto-01","conferencia")
    const stats=refs("herois-09","conferencia")
    for(const [k,s] of Object.entries(stats.samples))expect(s).toEqual(pilot.samples[k])
    const hashes=new Set<string>()
    for(const [pack,count] of [["piloto-01",45],["herois-09",120]] as const){
        const manifest=refs(pack,"sources")
        const files=audioPaths.filter(f=>f.startsWith(`audio/${pack}/`))
        expect(files).toHaveLength(count)
        for(const file of files){
            const hash=createHash("sha256").update(readFileSync(`public/assets/${file}`)).digest("hex")
            expect(manifest[basename(file,".mp3")].mp3).toBe(hash)
            hashes.add(hash)
            expect(inventory.has(`assets/${file}?v=s09`)).toBe(true)
        }
    }
    expect(hashes.size).toBe(165)
    const variants=new Variations()
    expect(new Set(Object.values(heroSounds).filter(s=>s.signature).map(s=>s.hero)).size).toBe(8)
    for(const k of Object.keys(heroSounds) as HeroCue[]){
        expect(variants.next(k)).not.toBe(variants.next(k))
        expect(sounds[k].files).toHaveLength(3)
        for(const f of sounds[k].files){
            const m=stats.mp3[basename(f,".mp3")]
            expect(m.duration).toBe(sounds[k].duration)
            expect(m.onsetMs).toBeLessThan(30)
            expect(m.tailMs).toBeLessThan(300)
            expect(m.dBTP).toBeLessThan(-.95)
            if(k==="aegisHum")expect(m.seam).toBeLessThan(.01)
        }
    }
})
