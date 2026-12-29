import {it,expect,vi,afterEach} from "vitest"
afterEach(()=>vi.unstubAllGlobals())
import {AdventureMusicCatalog} from "../../src/game/systems/Audio/AdventureMusicCatalog"
import {bossMusic,music,tracks} from "../../src/game/systems/Audio/MusicCatalog"
import {existsSync} from "node:fs"

it("aceita conjuntos completos por faixa sem substituir Passos ou liberar outros arquivos",()=>{
    const c=new AdventureMusicCatalog()
    const files=(k:"steps"|"nightLord"|"sepulchre")=>music[k].chunks.map(b=>({name:b.file.slice(6),size:b.bytes} as File))
    expect(c.attach(files("steps"))).toBe(true)
    expect(c.boss("lich")).toBe("flight")
    expect(c.attach([...files("nightLord"),...files("sepulchre").slice(1)])).toBe(false)
    expect(c.boss("lich")).toBe("flight")
    expect(c.attach([...files("nightLord"),...files("sepulchre")])).toBe(true)
    expect(c.explore("dark-dungeon")).toBe("steps")
    expect(c.explore("necropolis","condemned")).toBe("sepulchre")
    expect(c.boss("lich")).toBe("nightLord")
    expect(c.boss("skeleton_necromancer")).toBe("flight")
    expect(c.boss("devourer","lastStand")).toBe("lastStand")
    c.clear()
    expect(()=>c.file(music.nightLord.chunks[0].file)).toThrow("cache")
})

it("compartilha só o tema por espécie, com fallback local",()=>{
    const c=new AdventureMusicCatalog()
    expect(c.boss("skeleton_king")).toBe(bossMusic("skeleton_king"))
    expect(c.boss("skeleton_king")).toBe("king")
    expect(c.boss("slime")).toBe("flight")
})
it("mantém V3 em escuta local e exige o conjunto inteiro",async()=>{
    const c=new AdventureMusicCatalog()
    expect(music.steps.source.sha256).toBe("7c1f7b2d3f0216011a4a9419a9a1c1ea19f836ce3b72b6653093c9cd3b64e13c")
    expect(tracks).not.toContain("steps")
    vi.stubGlobal("crypto",{subtle:{digest:async (_:string,bytes:ArrayBuffer)=>bytes}})
    const files=music.steps.chunks.map(b=>{
        expect(existsSync(`public/assets/${b.file}`)).toBe(false)
        return {name:b.file.split("/").pop(),size:b.bytes,arrayBuffer:async()=>Uint8Array.from(Buffer.from(b.hash,"hex")).buffer} as File
    })
    expect(await c.verify(files.slice(1),new AbortController().signal)).toBe(false)
    expect(c.explore("dark-dungeon")).toBeUndefined()
    expect(await c.verify(files,new AbortController().signal)).toBe(true)
    const extra=music.lord.chunks.map(b=>({name:b.file.slice(6),size:b.bytes,
        arrayBuffer:async()=>Uint8Array.from(Buffer.from(b.hash,"hex")).buffer} as File))
    expect(await c.verify(extra,new AbortController().signal)).toBe(true)
    expect(c.boss("archdemon")).toBe("lord")
    extra[0].arrayBuffer=extra[1].arrayBuffer
    expect(await c.verify(extra,new AbortController().signal)).toBe(false)
    expect(c.explore("dark-dungeon")).toBe("steps")
    expect(c.explore("necropolis")).toBeUndefined()
    const grove=music.grove.chunks.map(b=>({name:b.file.split("/").pop(),size:b.bytes} as File))
    expect(c.attach([...files,...grove.slice(1)])).toBe(false)
    expect(c.explore("forgotten-forest")).toBeUndefined()
    expect(c.explore("dark-dungeon")).toBe("steps")
    expect(c.attach([...files,...grove])).toBe(true)
    expect(c.explore("forgotten-forest")).toBe("grove")
    expect(c.explore("dark-dungeon")).toBe("steps")
    expect(c.explore("frozen-cathedral")).toBeUndefined()
    c.clear()
    expect(c.explore("dark-dungeon")).toBeUndefined()
    expect(()=>c.file(music.steps.chunks[0].file)).toThrow("cache")
})
