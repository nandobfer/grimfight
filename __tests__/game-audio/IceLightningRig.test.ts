import { expect,it } from "vitest"
import { readFileSync } from "node:fs"
import { createHash } from "node:crypto"
import { examples } from "../../src/game/systems/Audio/IceLightningExamples"
import { iceSounds, iceOwners, icePack } from "../../src/game/systems/Audio/IceLightningSounds"
import { sounds } from "../../src/game/systems/Audio/AudioCatalog"

it("inclui todas as fases na escuta, com amostras verificadas contra a V1",()=>{
    const manifest=(pack:string)=>JSON.parse(readFileSync(`assets-src/audio/packages/${pack}/conferencia.json`,"utf8"))
    const refs=manifest(icePack), v1=manifest("piloto-01")
    const guide=readFileSync(`assets-src/audio/packages/${icePack}/guia.txt`,"utf8")
    expect(guide).toContain("CC0-1.0")
    for(const key of Object.keys(refs.samples)) {
        expect(refs.samples[key]).toEqual(v1.samples[key])
        expect(guide).toContain(key)
    }
    expect(new Set(Object.values(iceOwners)).size).toBe(6)
    const keys=Object.values(examples).flat()
    for(const key of keys) expect(sounds[key]).toBeDefined()
    for(const [k,s] of Object.entries(iceSounds)){
        expect(keys).toContain(k)
        for(const file of s.files){
            const r=refs.mp3[file.split("/").pop()!.slice(0,-4)]
            expect(r.seam).toBeLessThan(.01)
            expect(r.lead).toBeLessThan(.025*44100)
            expect(r.tail).toBeLessThan(.1*44100)
        }
    }
})

// Optional authoring evidence: WAV masters stay outside the checkout and CI.
const masters=process.env.SFX_S05_MASTERS
it.runIf(masters)("confere os pares WAV/MP3 externos contra o manifesto distribuído",()=>{
    const hashes=JSON.parse(readFileSync(`assets-src/audio/packages/${icePack}/sources.json`,"utf8"))
    for(const name of Object.keys(hashes)) for(const ext of ["wav","mp3"]){
        const bytes=readFileSync(`${masters}/${name}.${ext}`)
        expect(createHash("sha256").update(bytes).digest("hex")).toBe(hashes[name][ext])
    }
})
