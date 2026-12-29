import {it,expect,afterEach} from "vitest"
import {createHash,webcrypto} from "node:crypto"
import {existsSync,readFileSync} from "node:fs"
import {join} from "node:path"
import {music,themeTracks,musicPaths,tracks} from "../../src/game/systems/Audio/MusicCatalog"
import {adventureCatalog as catalog} from "../../src/game/systems/Audio/AdventureMusicCatalog"
import {bossPlan} from "../../src/game/systems/Adventure/Expedition/AdventureBossPlan"
import {vi} from "vitest"

afterEach(()=>{catalog.clear();vi.unstubAllGlobals()})
it("mantém as candidatas fora da publicação e verifica os cortes",()=>{
    const seen=new Set<string>()
    for(const key of themeTracks){
        let frames=0
        expect(tracks).not.toContain(key)
        for(const b of music[key].chunks){
            expect(b.start).toBe(frames)
            frames+=b.frames
            expect(seen.has(b.file)).toBe(false)
            seen.add(b.file)
            expect(musicPaths).not.toContain(b.file)
            expect(existsSync("public/assets/"+b.file)).toBe(false)
            expect(()=>catalog.file(b.file)).toThrow("cache")
        }
        expect(frames).toBe(music[key].frames)
        expect(music[key].chunks.some(b=>b.start===music[key].loop)).toBe(true)
    }
    expect(catalog.boss("ancient_ent")).toBe("flight")
    expect(catalog.boss("glacial_guardian","lastStand")).toBe("lastStand")
})
const take=process.env.MUSIC_PRIVATE_S24
it.runIf(take)("valida os WAV e todos os blocos locais, preservando anexos após corrupção",async()=>{
    vi.stubGlobal("crypto",webcrypto)
    const signal=new AbortController().signal
    for(const key of themeTracks.filter(k=>music[k].pack==="s24")){
        const track=music[key]
        expect(createHash("sha256").update(readFileSync(join(take!,key+".wav"))).digest("hex")).toBe(track.master)
        const files=track.chunks.map(b=>new File([Uint8Array.from(readFileSync(join(take!,b.file)))],b.file.split("/").pop()!))
        expect(await catalog.verify(files,signal)).toBe(true)
        const first=files[0]
        files[0]=new File([new Uint8Array(first.size)],first.name)
        expect(await catalog.verify(files,signal)).toBe(false)
        expect(catalog.file(track.chunks[0].file)).toBe(first)
    }
    expect(catalog.explore("forgotten-forest")).toBe("grove")
    expect(catalog.explore("frozen-cathedral")).toBe("snow")
    expect(catalog.explore("dark-dungeon")).toBeUndefined()
})
it("confere os roteiros de escuta na composição procedural",()=>{
    for(const [theme,seed,boss] of [["forgotten-forest",10,"ancient_ent"],["frozen-cathedral",13,"glacial_guardian"]] as const){
        expect(bossPlan({theme,size:"small",floor:1,seed}).monster).toBe(boss)
        expect(bossPlan({theme,size:"small",floor:1,seed:42}).monster).not.toBe(boss)
    }
})
