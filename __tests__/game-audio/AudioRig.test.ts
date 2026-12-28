import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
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

it("distribui o piloto intacto e todas as famílias com duração, hash e URL versionada", () => {
    expect(cues.filter(k=>sounds[k].pack==="piloto-01")).toHaveLength(15)
    const inventory = runtimePaths("teste")
    const unique = new Set<string>()
    for (const key of cues) {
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
            expect(inventory.has(`assets/${file}?v=teste`)).toBe(true)
            unique.add(hash)
        }
    }
    expect(unique.size).toBe(audioPaths.length)
    expect([...inventory].filter((p) => p.startsWith("assets/audio/"))).toHaveLength(audioPaths.length)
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
