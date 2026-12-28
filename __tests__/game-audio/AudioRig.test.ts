import { createHash } from "node:crypto"
import { readFileSync, readdirSync } from "node:fs"
import { basename } from "node:path"
import { it, expect, vi } from "vitest"
import { runtimePaths } from "../../vite/pwaInventory.mjs"
import { audioPaths, cues, sounds, Variations } from "../../src/game/systems/Audio/AudioCatalog"
import { dungeonSounds,dungeonPack } from "../../src/game/systems/Audio/DungeonAudioCatalog"

it("confere as emendas do pacote após a decodificação e a preservação dos pacotes anteriores",()=>{
    const refs=JSON.parse(readFileSync(`assets-src/audio/packages/${dungeonPack}/conferencia.json`,"utf8"))
    expect(audioPaths.filter(p=>p.startsWith("audio/combate-universal-01/"))).toHaveLength(228)
    for(const def of Object.values(dungeonSounds)) for(const path of def.files){
        const entry=refs.mp3[basename(path,".mp3")]
        expect(entry.dBTP).toBeLessThan(-.95)
        expect(entry.onset).toBeLessThan(.03)
        if(def.mode==="persistent"){
            expect(entry.loopStart).toBe(.1)
            expect(entry.loopEnd).toBe(def.duration-.1)
            expect(entry.seam).toBeLessThan(.06)
        }
    }
})

it.each([["tecnicas-fisicas-08",29], ["piloto-01", 15], ["progressao-20", 7], ["comercio-18", 29], ["combate-universal-01", 76], ["gelo-eletricidade-05",25], ["veneno-alquimia-07",22], ["bestiario-04",40],["arcano-10",42]] as const)("distribui %s com duração, hash e URL versionada", (pack, count) => {
    const dir = `assets-src/audio/packages/${pack}/`
    const hashes = JSON.parse(readFileSync(dir + "sources.json", "utf8"))
    const refs = JSON.parse(readFileSync(dir + "conferencia.json", "utf8"))
    const keys = cues.filter(k => sounds[k].pack === pack)
    expect(keys).toHaveLength(count)
    expect(readdirSync(`public/assets/audio/${pack}`).sort()).toEqual(Object.keys(hashes).map(k => k+".mp3").sort())
    const inventory = runtimePaths("teste")
    if(pack==="arcano-10"){
        const original=JSON.parse(readFileSync("assets-src/audio/packages/piloto-01/conferencia.json","utf8"))
        for(const [k,sample] of Object.entries(refs.samples)){
            expect(sample).toMatchObject({...original.samples[k],license:"CC0-1.0",author:expect.any(String)})
        }
    }
    const unique = new Set<string>()
    const reels = pack === "piloto-01" ? ["grimfight-15-efeitos","grimfight-combate"] : []
    expect(Object.keys(refs.mp3).sort()).toEqual([...Object.keys(hashes), ...reels].sort())
    if (pack === "comercio-18" || pack === "progressao-20" || pack === "bestiario-04") {
        const original = JSON.parse(readFileSync("assets-src/audio/packages/piloto-01/conferencia.json", "utf8"))
        for (const [key, sample] of Object.entries(refs.samples)) expect(sample).toEqual(original.samples[key])
    }
    for (const key of keys) {
        const s = sounds[key]
        const dir = `assets-src/audio/packages/${s.pack}/`
        const hashes = JSON.parse(readFileSync(dir + "sources.json", "utf8"))
        const refs = JSON.parse(readFileSync(dir + "conferencia.json", "utf8"))
        expect(s.files).toHaveLength(3)
        for (const file of s.files) {
            const slug = basename(file, ".mp3")
            const bytes = readFileSync("public/assets/" + file)
            const hash = createHash("sha256").update(bytes).digest("hex")
            expect(hash).toBe(hashes[slug].mp3)
            expect(refs.mp3[slug]).toMatchObject({ duration: s.duration, bytes: bytes.length })
            expect(refs.mp3[slug].dBTP).toBeLessThan(-.95)
            if(pack==="tecnicas-fisicas-08"){
                expect(refs.mp3[slug]).toMatchObject({hz:44100,channels:2,clipped:0})
                expect(refs.mp3[slug].onset).toBeLessThan(.03)
                expect(refs.mp3[slug].tail).toBeLessThan(.3)
                if(s.mode==="persistent")expect(refs.mp3[slug]).toMatchObject({loopStart:.1,loopEnd:s.duration-.1,seam:expect.any(Number)})
            }
            if(pack==="arcano-10"){
                expect(refs.mp3[slug].onsetMs).toBeLessThan(30)
                expect(refs.mp3[slug].tailMs).toBeLessThan(300)
                expect(hashes[slug].wav).toMatch(/^[a-f0-9]{64}$/)
                if(s.mode==="persistent"){
                    expect(refs.mp3[slug].loopStart).toBe(.1)
                    expect(refs.mp3[slug].loopEnd).toBe(s.duration-.1)
                    expect(refs.mp3[slug].seam).toBeLessThan(.06)
                }
            }
            if(pack==="bestiario-04") {
                expect(refs.mp3[slug].onsetMs).toBeLessThan(50)
                expect(hashes[slug].wav).toMatch(/^[a-f0-9]{64}$/)
            }
            expect(inventory.has(`assets/${file}?v=teste`)).toBe(true)
            unique.add(hash)
        }
    }
    expect(audioPaths.every(path => !path.startsWith("music/"))).toBe(true)
    expect(unique.size).toBe(count*3)
    expect([...inventory].filter((p) => p.startsWith("assets/audio/"))).toHaveLength(audioPaths.length)
})

it("não repete o mesmo arquivo entre pacotes", () => {
    const hashes = audioPaths.map((file) => createHash("sha256").update(readFileSync("public/assets/" + file)).digest("hex"))
    expect(new Set(hashes).size).toBe(audioPaths.length)
})

it("alterna todas as variantes por família sem consumir sorteios", () => {
    const rng = vi.spyOn(Math, "random")
    const v = new Variations()
    const results = cues.map((k) => Array.from({ length: 6 }, () => v.next(k)))
    const calls = rng.mock.calls.length
    rng.mockRestore()
    expect(calls).toBe(0)
    cues.forEach((k, i) => expect(results[i]).toEqual([...sounds[k].files, ...sounds[k].files]))
})
