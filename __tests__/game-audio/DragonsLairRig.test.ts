import {it,expect} from "vitest"
import {createHash} from "node:crypto"
import {readFileSync,readdirSync} from "node:fs"
import {audioPaths,sounds} from "../../src/game/systems/Audio/AudioCatalog"
import {lairSounds,lairPack} from "../../src/game/systems/Audio/DragonsLairCatalog"
import {sweepMp3Sha256,sweepPcmSha256,sweepStereo16} from "../../src/game/systems/Audio/TailSweepSamples"

it("vincula a reserva da Varredura à variante A distribuída",()=>{
    const mp3=readFileSync(`public/assets/${sounds["tail-sweep-burst"].files[0]}`)
    expect(sweepMp3Sha256).toBe(createHash("sha256").update(mp3).digest("hex"))
    const pcm=Buffer.from(sweepStereo16,"base64")
    expect(pcm.length).toBe(Math.round(sounds["tail-sweep-burst"].duration*44100)*4)
    expect(sweepPcmSha256).toBe(createHash("sha256").update(pcm).digest("hex"))
})

it.each([lairPack,"piloto-01"])("distribuição e hashes: %s",pack=>{
    const dir=`assets-src/audio/packages/${pack}`
    const hashes=JSON.parse(readFileSync(`${dir}/sources.json`,"utf8"))
    const report=JSON.parse(readFileSync(`${dir}/conferencia.json`,"utf8"))
    const files=audioPaths.filter(f=>f.startsWith(`audio/${pack}/`))
    expect(files).toHaveLength(pack===lairPack?156:45)
    expect(readdirSync(`public/assets/audio/${pack}`).sort()).toEqual(files.map(f=>f.split("/")[2]).sort())
    const distinct=new Set<string>()
    for(const file of files){
        const key=file.split("/")[2].slice(0,-4)
        const hash=createHash("sha256").update(readFileSync(`public/assets/${file}`)).digest("hex")
        expect(hash).toBe(hashes[key].mp3)
        distinct.add(hash)
        if(pack!==lairPack)continue
        const m=report.mp3[key]
        expect(m.clipped).toBe(0)
        expect(m.dBTP).toBeLessThan(-.95)
        expect(m.decodedBytes).toBe(Math.round(m.duration*m.rate)*m.channels*4)
        expect(hashes[key].wav).toMatch(/^[0-9a-f]{64}$/)
    }
    expect(distinct.size).toBe(files.length)
    if(pack!==lairPack)return
    for(const sample of Object.values(report.samples))expect(sample).toMatchObject({author:expect.any(String),license:"CC0-1.0"})
    for(const [key,def] of Object.entries(lairSounds)){
        expect(sounds[key as keyof typeof sounds]).toBe(def)
        expect(def.files).toHaveLength(3)
        for(const v of "abc"){
            const m=report.mp3[`${key}-${v}`]
            expect(m.duration).toBe(def.duration)
            if(def.mode==="persistent"){
                expect(m.loopStart).toBe(def.loopMargin)
                expect(m.loopEnd).toBeCloseTo(def.duration-def.loopMargin!)
                expect(m.seam).toBeLessThan(.1)
            }
        }
    }
})
