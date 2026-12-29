import {expect,it} from "vitest"
import {existsSync,readFileSync} from "node:fs"
import {createHash} from "node:crypto"
import {music,musicPaths,bossMusic} from "../../src/game/systems/Audio/MusicCatalog"
import {AdventureMusicCatalog,adventureCatalog,exploration} from "../../src/game/systems/Audio/AdventureMusicCatalog"
import {scenarios} from "./s26Fixture"

it("confere matrizes, continuidade, procedência e exclusão dos blocos privados",async()=>{
    const files:File[]=[]
    const names=new Set<string>()
    for(const [theme,area,species,boss] of scenarios){
        expect(exploration[theme]).toEqual([area])
        expect(bossMusic(species)).toBe(boss)
        expect(adventureCatalog.boss(species)).toBe("flight")
        expect(adventureCatalog.explore(theme)).toBeUndefined()
        for(const key of [area,boss]){
            const t=music[key]
            expect(t).toMatchObject({terms:"private",license:"pending",distributable:false,rate:44100,loop:0})
            expect(t.master).toMatch(/^[a-f0-9]{64}$/)
            expect(t.markers[0]).toBe(0)
            expect(t.markers.every(m=>m<t.frames)).toBe(true)
            expect(existsSync(t.recipe)).toBe(true)
            let frames=0
            for(const block of t.chunks){
                expect(block.start).toBe(frames)
                frames+=block.frames
                expect(names.has(block.file)).toBe(false)
                names.add(block.file)
                expect(musicPaths).not.toContain(block.file)
                expect(existsSync("public/assets/"+block.file)).toBe(false)
                expect(()=>adventureCatalog.file(block.file)).toThrow("cache")
                if(process.env.S26_TAKE){
                    const bytes=readFileSync(process.env.S26_TAKE+"/"+block.file)
                    files.push(new File([bytes],block.file.slice(6)))
                    expect(bytes.length).toBe(block.bytes)
                    expect(createHash("sha256").update(bytes).digest("hex")).toBe(block.hash)
                }
            }
            expect(frames).toBe(t.frames)
        }
    }
    if(files.length){
        const catalog=new AdventureMusicCatalog()
        expect(await catalog.verify(files,new AbortController().signal)).toBe(true)
        for(const [theme,area,species,boss] of scenarios){
            expect(catalog.explore(theme)).toBe(area)
            expect(catalog.boss(species)).toBe(boss)
        }
        catalog.clear()
        expect(catalog.boss("elder_dragon")).toBe("flight")
    }
})
