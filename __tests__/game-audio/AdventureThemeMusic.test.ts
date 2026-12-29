import {it,expect,afterEach,vi} from "vitest"
import {AdventureMusic} from "../../src/game/systems/Audio/AdventureMusic"
import {timing} from "../../src/game/systems/Audio/AdventureMusicState"
import {adventureCatalog} from "../../src/game/systems/Audio/AdventureMusicCatalog"
import type {Creature} from "../../src/game/creature/Creature"
import {thematicFixture,settle} from "./musicFixture"
import {music} from "../../src/game/systems/Audio/MusicCatalog"

afterEach(()=>{music.wrath.distributable=false;adventureCatalog.clear();vi.restoreAllMocks();vi.unstubAllGlobals();vi.useRealTimers()})
const frame={phase:"explore",near:false,shop:false,rage:false,revision:1} as const
const hero={team:{}} as Creature,enemy={team:{}} as Creature
it.each([false,true])("Sons preserva a entrada do Ent (já iniciou: %s)",async started=>{
    vi.useFakeTimers()
    const {player}=thematicFixture()
    music.wrath.distributable=true
    const report=vi.fn()
    const a=new AdventureMusic("forgotten-forest",hero,vi.fn(),report)
    const tick=()=>a.tick(player,1,performance.now(),{...frame,phase:"battle"},()=>"ancient_ent")
    tick()
    if(started) await settle()
    a.audition(true)
    vi.advanceTimersByTime(5000)
    a.audition(false)
    tick()
    await settle()
    expect(player.sounding("wrath")).toBe(true)
    expect(report.mock.calls.map(([,signal])=>signal)).toEqual(["eligible","matched"])
    expect(report.mock.calls[1][2]).toBe(report.mock.calls[0][2])
    expect(report.mock.calls[1][3]).toBe(0)
    a.close()
})
for(const [theme,base,boss,track] of [
    ["forgotten-forest","grove","ancient_ent","wrath"],
    ["frozen-cathedral","snow","glacial_guardian","frostMarch"],
] as const){
    it(`${theme}: descoberta, contato, recuperação, chefe e retorno sem reinício`,async()=>{
        const {player,context,load}=thematicFixture()
        const species=vi.fn(()=>boss)
        const a=new AdventureMusic(theme,hero,vi.fn())
        const tick=async(at:number,params:Partial<Parameters<AdventureMusic["tick"]>[3]>={})=>{
            a.tick(player,at,at,{...frame,...params},species)
            await settle()
        }
        await tick(0)
        context.currentTime=2
        await tick(10,{near:true})
        await tick(20,{shop:true})
        a.contact(30,enemy,hero)
        await tick(30)
        expect(player.sounding(base)).toBe(true)
        const at=30+timing.confirm
        a.contact(at,enemy,hero)
        await tick(at)
        expect(player.sounding("flight")).toBe(true)
        const end=at+timing.minimum+timing.grace
        await tick(end)
        expect(player.cursor(base)).toBe(2)
        expect(species).not.toHaveBeenCalled()
        expect(load.mock.calls.some(([b])=>b.file.includes(track))).toBe(false)
        await tick(end+1,{phase:"battle"})
        expect(player.sounding(track)).toBe(true)
        const count=load.mock.calls.length
        await tick(end+2,{phase:"battle",rage:true})
        expect(load.mock.calls).toHaveLength(count)
        await tick(end+3,{phase:"won",revision:2})
        expect(player.sounding(base)).toBe(true)
        expect(player.cursor(base)).toBe(2)
        a.close()
        expect(player.snapshot.key).toBeUndefined()
    })
}
it("o tema não determina a espécie promovida",async()=>{
    const {player}=thematicFixture()
    const a=new AdventureMusic("forgotten-forest",hero,vi.fn())
    a.tick(player,0,0,{...frame,phase:"battle"},()=>"forest_spider")
    await settle()
    expect(player.sounding("flight")).toBe(true)
    a.close()
})
it("cancela a introdução na vitória, mesmo sem áudio na abertura da cena",async()=>{
    const {player,load}=thematicFixture()
    const a=new AdventureMusic("frozen-cathedral",hero,vi.fn())
    const species=vi.fn(()=>"glacial_guardian")
    a.tick(undefined,0,0,frame,species)
    expect(species).not.toHaveBeenCalled()
    a.tick(player,1,1,{...frame,phase:"battle"},species)
    const signal=load.mock.calls[0][1]
    const won={...frame,phase:"won",revision:2} as const
    a.tick(player,2,2,won,species)
    a.tick(player,3,3,won,species)
    await settle()
    expect(signal.aborted).toBe(true)
    expect(player.sounding("snow")).toBe(true)
    expect(load).toHaveBeenCalledTimes(3)
    a.close()
})
