import {readFileSync} from "node:fs"
import {createHash} from "node:crypto"
import {it,expect} from "vitest"
import {audioPaths,sounds,Variations} from "../../src/game/systems/Audio/AudioCatalog"
import {traitKeys,traitPack} from "../../src/game/systems/Audio/TraitSounds"

const manifest=(pack:string,name:string)=>JSON.parse(readFileSync(`assets-src/audio/packages/${pack}/${name}.json`,"utf8"))
const hash=(path:string)=>createHash("sha256").update(readFileSync(path)).digest("hex")
it.each([[traitPack,48],["piloto-01",45]] as const)("confere hashes e inventário %s",(pack,count)=>{
    const hashes=manifest(pack,"sources")
    const paths=audioPaths.filter(p=>p.startsWith(`audio/${pack}/`))
    expect(paths).toHaveLength(count)
    const unique=new Set<string>()
    for(const p of paths){
        const key=p.split("/").pop()!.slice(0,-4),ref=hashes[key]
        expect(hash(`public/assets/${p}`)).toBe(ref.mp3)
        expect(ref.wav).toMatch(/^[a-f0-9]{64}$/)
        if(pack===traitPack && process.env.SFX_S11_MASTERS)
            expect(hash(`${process.env.SFX_S11_MASTERS}/${key}.wav`)).toBe(ref.wav)
        unique.add(ref.mp3)
    }
    expect(unique.size).toBe(count)
})
it("fontes V1, variações, bordas e emendas decodificadas",()=>{
    const {samples,mp3}=manifest(traitPack,"conferencia"),pilot=manifest("piloto-01","conferencia")
    expect(Object.keys(samples).length).toBeGreaterThan(0)
    for(const k of Object.keys(samples)){
        expect(samples[k].sha256).toBe(pilot.samples[k].sha256)
        expect(samples[k].license).toBe("CC0-1.0")
        expect(samples[k].author).toBeTruthy()
    }
    const variants=new Variations(),edges:string[]=[]
    expect(traitKeys).toHaveLength(16)
    for(const k of traitKeys){
        const def=sounds[k]
        expect(def.files).toHaveLength(3)
        for(const file of def.files){
            expect(variants.candidates(k)[0]).toBe(file)
            variants.played(k,file)
            expect(variants.candidates(k)).not.toContain(file)
            const name=file.split("/").pop()!.slice(0,-4),m=mp3[name]
            expect(m.duration).toBe(def.duration)
            expect(readFileSync(`public/assets/${file}`).length).toBe(m.bytes)
            expect(m.dBTP).toBeLessThan(-1)
            expect(m.lead).toBeLessThan(.025*44100)
            expect(m.tail).toBeLessThan(.3*44100)
            if(m.edge>.01)edges.push(name)
            if(def.mode==="persistent"){
                expect(m.loopStart).toBe(def.loopMargin)
                expect(m.loopEnd).toBeCloseTo(def.duration-def.loopMargin!)
                expect(m.seam).toBeLessThan(.05)
            }
        }
    }
    expect(edges.sort()).toEqual(["incendiaryIgnite-b","incendiaryIgnite-c","sniperEscape-b"])
})
