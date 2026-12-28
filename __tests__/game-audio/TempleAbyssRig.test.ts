import {createHash} from "node:crypto"
import {readFileSync} from "node:fs"
import {basename} from "node:path"
import {expect,it} from "vitest"
import {runtimePaths} from "../../vite/pwaInventory.mjs"
import {audioPaths} from "../../src/game/systems/Audio/AudioCatalog"
import {templePack,templeSounds} from "../../src/game/systems/Audio/TempleAbyssAudioCatalog"

const hash=(path:string)=>createHash("sha256").update(readFileSync(path)).digest("hex")
const read=(pack:string,name:string)=>JSON.parse(readFileSync(`assets-src/audio/packages/${pack}/${name}.json`,"utf8"))
it("confere V1, créditos das fontes, níveis, emendas, variantes e inventário versionado",()=>{
    const inventory=runtimePaths("s15")
    const pilot=read("piloto-01","conferencia")
    const report=read(templePack,"conferencia")
    for(const sample of Object.values(report.samples)){
        expect(sample).toMatchObject({author:expect.any(String),license:"CC0-1.0"})
        expect(Object.values(pilot.samples)).toContainEqual(expect.objectContaining({sha256:sample.sha256,file:sample.file}))
    }
    const unique=new Set<string>()
    for(const [pack,total] of [["piloto-01",45],[templePack,264]] as const){
        const files=audioPaths.filter(p=>p.startsWith(`audio/${pack}/`))
        expect(files).toHaveLength(total)
        const manifest=read(pack,"sources")
        for(const file of files){
            const digest=hash("public/assets/"+file)
            const id=basename(file,".mp3")
            expect(digest).toBe(manifest[id].mp3)
            expect(inventory.has(`assets/${file}?v=s15`)).toBe(true)
            unique.add(digest)
            if(pack===templePack && process.env.SFX_TEMPLE)
                expect(hash(`${process.env.SFX_TEMPLE}/${id}.wav`)).toBe(manifest[id].wav)
        }
    }
    expect(unique.size).toBe(309)
    for(const def of Object.values(templeSounds)){
        expect(def.files).toHaveLength(3)
        for(const path of def.files){
            const m=report.mp3[basename(path,".mp3")]
            expect(m.duration).toBe(def.duration)
            expect(m.onset).toBeLessThan(.03)
            expect(m.tail).toBeLessThan(.3)
            expect(m.dBTP).toBeLessThan(-.95)
            if(def.mode==="persistent"){
                expect(m.loopStart).toBe(def.loopMargin)
                expect(m.loopEnd).toBe(def.duration-def.loopMargin!)
                expect(m.seam).toBeLessThan(.06)
            }
        }
    }
})
