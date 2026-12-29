import {it,expect} from "vitest"
import {AdventureMusicCatalog} from "../../src/game/systems/Audio/AdventureMusicCatalog"
import {bossMusic,music,tracks} from "../../src/game/systems/Audio/MusicCatalog"
import {existsSync} from "node:fs"

it("compartilha só o tema por espécie, com fallback local",()=>{
    const c=new AdventureMusicCatalog()
    expect(c.boss("skeleton_king")).toBe(bossMusic("skeleton_king"))
    expect(c.boss("skeleton_king")).toBe("king")
    expect(c.boss("slime")).toBe("flight")
})
it("mantém V3 em escuta local e exige o conjunto inteiro",()=>{
    const c=new AdventureMusicCatalog()
    expect(music.steps.source.sha256).toBe("7c1f7b2d3f0216011a4a9419a9a1c1ea19f836ce3b72b6653093c9cd3b64e13c")
    expect(tracks).not.toContain("steps")
    const files=music.steps.chunks.map(b=>{
        expect(existsSync(`public/assets/${b.file}`)).toBe(false)
        return {name:b.file.split("/").pop(),size:b.bytes} as File
    })
    expect(c.attach(files.slice(1))).toBe(false)
    expect(c.explore("dark-dungeon")).toBeUndefined()
    expect(c.attach(files)).toBe(true)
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
