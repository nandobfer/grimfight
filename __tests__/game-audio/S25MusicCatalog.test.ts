import { it,expect } from "vitest"
import { createHash } from "node:crypto"
import { existsSync,readFileSync } from "node:fs"
import { join } from "node:path"
import { music,s25,tracks,musicPaths,bossMusic } from "../../src/game/systems/Audio/MusicCatalog"
import { bossPlan } from "../../src/game/systems/Adventure/Expedition/AdventureBossPlan"
import { AdventureMusicCatalog } from "../../src/game/systems/Audio/AdventureMusicCatalog"

it("confere origem, blocos contínuos, reprodução e isolamento de todas as tomadas",()=>{
    const files=new Set<string>()
    expect(s25).toHaveLength(5)
    for(const key of s25){
        const t=music[key]
        expect(t.source.sha256).toMatch(/^[a-f0-9]{64}$/)
        expect(Math.round(t.frames*1000/t.rate)).toBe(t.source.duracaoMs)
        expect(t.peak).toBeLessThan(0)
        expect(tracks).not.toContain(key)
        expect(t.chunks.some(b=>b.start===t.loop)).toBe(true)
        let at=0
        for(const b of t.chunks){
            expect(b.start).toBe(at)
            at+=b.frames
            expect(files.has(b.file)).toBe(false)
            files.add(b.file)
            expect(musicPaths).not.toContain(b.file)
            expect(existsSync(`public/assets/${b.file}`)).toBe(false)
            for(const path of [process.env.MUSIC_PRIVATE_S25,process.env.MUSIC_REPLAY_S25]){
                if(!path) continue
                const bytes=readFileSync(join(path,b.file))
                expect(bytes.length).toBe(b.bytes)
                expect(createHash("sha256").update(bytes).digest("hex")).toBe(b.hash)
            }
        }
        expect(at).toBe(t.frames)
    }
})

it.each([["necropolis",20,"nightLord"],["necropolis",47279,"nightLord"],["abyssal-void",1327,"awakening"],["abyssal-void",4788,"awakening"]] as const)(
    "%s seed %i: seleciona pela espécie do plano real",(theme,seed,key)=>{
        expect(bossMusic(bossPlan({theme,seed,size:"small",floor:1}).monster)).toBe(key)
    })

it.runIf(process.env.MUSIC_PRIVATE_S25)("valida os arquivos reais como o seletor de Debug",async()=>{
    const catalog=new AdventureMusicCatalog()
    const files=s25.flatMap(key=>music[key].chunks.map(b=>new File(
        [readFileSync(join(process.env.MUSIC_PRIVATE_S25!,b.file))],b.file.slice(6))))
    expect(await catalog.audition(files,new AbortController().signal)).toBe(true)
    expect(s25.every(k=>catalog.available(k))).toBe(true)
    catalog.clear()
    expect(s25.some(k=>catalog.available(k))).toBe(false)
})
