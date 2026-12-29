import {afterEach,expect,it,vi} from "vitest"
import type { Creature } from "../../src/game/creature/Creature"
import { AdventureMusic } from "../../src/game/systems/Audio/AdventureMusic"
import { MusicDirector } from "../../src/game/systems/Audio/MusicDirector"
import { AudioMixer } from "../../src/game/systems/Audio/AudioMixer"
import { adventureCatalog } from "../../src/game/systems/Audio/AdventureMusicCatalog"
import { timing } from "../../src/game/systems/Audio/AdventureMusicState"
import { music } from "../../src/game/systems/Audio/MusicCatalog"
import { fixture,regionalFixture,settle } from "./musicFixture"

afterEach(()=>{adventureCatalog.clear();vi.restoreAllMocks();vi.unstubAllGlobals()})
const frame={phase:"explore",revision:0,near:false,shop:false,rage:false} as const
const hero={team:{}} as Creature, enemy={team:{}} as Creature
it("retomar Catedral na vez de Sepulcro não transforma a seleção errada em acerto",async()=>{
    const {ctx}=regionalFixture()
    const d=new MusicDirector(new AudioMixer(ctx,ctx.destination,vi.fn()))
    const report=vi.fn()
    const a=new AdventureMusic("necropolis",hero,vi.fn(),undefined,report)
    const previous=[music.sepulchre.distributable,music.condemned.distributable]
    try{
        music.sepulchre.distributable=music.condemned.distributable=true
        vi.spyOn(adventureCatalog,"explore").mockReturnValue("condemned")
        const tick=()=>a.tick(d,0,0,frame,()=>"")
        tick()
        await settle()
        expect(d.sounding("condemned")).toBe(true)
        a.pause()
        d.gamePause(true)
        d.gamePause(false)
        tick()
        await settle()
        tick()
        expect(d.sounding("condemned")).toBe(true)
        a.close()
        expect(report.mock.calls.map(([event])=>event)).toEqual(["enter","cancel","enter","exit"])
    } finally {
        [music.sepulchre.distributable,music.condemned.distributable]=previous
    }
})
it.each([["necropolis","lich","nightLord"],["abyssal-void","devourer","awakening"]] as const)(
    "%s: entrada pronta antes da confirmação, cancelável mesmo no portão",async(theme,name,key)=>{
        const {ctx,context,fetch}=fixture()
        const d=new MusicDirector(new AudioMixer(ctx,ctx.destination,vi.fn()))
        const species=vi.fn(()=>name)
        const a=new AdventureMusic(theme,hero,vi.fn())
        vi.spyOn(adventureCatalog,"explore").mockReturnValue("gathering")
        vi.spyOn(adventureCatalog,"available").mockImplementation(k=>k===key || music[k].distributable)
        vi.spyOn(adventureCatalog,"file").mockReturnValue(undefined)
        a.tick(d,0,0,frame,species)
        await settle()
        expect(d.sounding("gathering")).toBe(true)
        const block=music[key].chunks[0]
        const reads:AbortSignal[]=[]
        let release!:()=>void
        fetch.mockImplementation(async(url:string,opts?:RequestInit)=>{
            if(!url.includes(block.file)) return {ok:true,arrayBuffer:async()=>new ArrayBuffer(0)}
            reads.push(opts!.signal!)
            await new Promise<void>(resolve=>{release=resolve})
            return {ok:true,arrayBuffer:async()=>new ArrayBuffer(block.bytes)}
        })
        context.decodeAudioData.mockImplementation(async()=>({duration:(block.frames+2*block.pad)/44100}))
        const gate={...frame,near:true}
        a.tick(d,1,1,gate,species)
        expect(reads).toHaveLength(1)
        a.tick(d,2,2,{...gate,voting:true},species)
        a.tick(d,3,3,gate,species)
        expect(reads[0].aborted).toBe(true)
        release()
        await settle()
        expect(d.ready(key)).toBe(false)
        a.tick(d,4,4,{...gate,voting:true},species)
        expect(reads).toHaveLength(2)
        release()
        await settle()
        expect(d.ready(key)).toBe(true)
        expect(d.sounding("gathering")).toBe(true)
        expect(species).not.toHaveBeenCalled()
        fetch.mockClear()
        fetch.mockImplementation(async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(0)}))
        a.tick(d,5,5,{...frame,phase:"battle"},species)
        expect(d.sounding(key)).toBe(true)
        expect(fetch.mock.calls.some(([url])=>url.includes(block.file))).toBe(false)
        a.close()
        expect(d.ready(key)).toBe(false)
    })

it.each(["awakening","flight"] as const)("mede falha do Lich mesmo quando o seletor devolve %s",async wrong=>{
    const {ctx}=regionalFixture()
    const d=new MusicDirector(new AudioMixer(ctx,ctx.destination,vi.fn()))
    const report=vi.fn()
    const a=new AdventureMusic("necropolis",hero,vi.fn(),undefined,report)
    const previous=music.nightLord.distributable
    try{
        music.nightLord.distributable=true
        vi.spyOn(adventureCatalog,"boss").mockReturnValue(wrong)
        const tick=()=>a.tick(d,1,1,{...frame,phase:"battle"},()=>"lich")
        tick()
        await settle()
        tick()
        expect(d.sounding(wrong)).toBe(true)
        a.close()
        expect(report.mock.calls).toEqual([["enter","necropolis_boss"],["exit","necropolis_boss"]])
    } finally {music.nightLord.distributable=previous}
})
it.each([["necropolis","sepulchre","condemned","lich","nightLord"],["abyssal-void","drowned","drowned","devourer","awakening"]] as const)(
    "%s: alterna só após recuperação, sem revelar o chefe",(async(theme,first,second,name,boss)=>{
        const {ctx,context}=regionalFixture()
        const d=new MusicDirector(new AudioMixer(ctx,ctx.destination,vi.fn()))
        const species=vi.fn(()=>name),report=vi.fn()
        const a=new AdventureMusic(theme,hero,vi.fn(),undefined,report)
        a.tick(d,0,0,frame,species)
        await settle()
        expect(d.sounding(first)).toBe(true)
        context.currentTime=1
        a.tick(d,1,1,{...frame,shop:true},species)
        a.tick(d,2,2,{...frame,near:true},species,2)
        expect(d.cursor(first)).toBe(1)
        const at=2+timing.confirm
        a.tick(d,at,at,frame,species,at)
        await settle()
        a.tick(d,at+timing.confirm+1,at+timing.confirm+1,frame,species)
        expect(d.sounding("flight")).toBe(true)
        const end=at+timing.minimum+timing.grace
        a.tick(d,end,end,frame,species)
        await settle()
        expect(d.sounding(second)).toBe(true)
        expect(species).not.toHaveBeenCalled()
        const battle={...frame,phase:"battle"} as const
        a.tick(d,end+1,end+1,battle,species)
        await settle()
        expect(d.sounding(boss)).toBe(true)
        context.currentTime=3
        a.tick(d,end+2,end+2,{...battle,rage:true},species)
        expect(d.cursor(boss)).toBe(2)
        a.tick(d,end+3,end+3,{...frame,phase:"won",revision:1},species)
        await settle()
        expect(d.sounding(first)).toBe(true)
        expect(d.cursor(first)).toBeGreaterThanOrEqual(1)
        a.close()
        expect(report).not.toHaveBeenCalled()
    }))
it("explora, antecipa, atravessa a loja, retoma, enfrenta o Rei e volta à exploração",async()=>{
    const {ctx,context,fetch}=fixture()
    // Stand in for the private source with a licensed, decodable track.
    vi.spyOn(adventureCatalog,"explore").mockReturnValue("gathering")
    const report=vi.fn(),species=vi.fn(()=>"skeleton_king")
    const d=new MusicDirector(new AudioMixer(ctx,ctx.destination,vi.fn()))
    const a=new AdventureMusic("dark-dungeon",hero,report)
    const shop={...frame,shop:true,near:true}
    a.tick(d,0,0,frame,species)
    await settle()
    context.currentTime=2
    a.tick(d,100,100,shop,species)
    expect(d.sounding("gathering")).toBe(true)
    a.action(100,"arrowHit",enemy,hero,1)
    a.tick(d,100,100,shop,species)
    await settle()
    expect(d.sounding("gathering")).toBe(true)
    const at=100+timing.confirm
    a.action(at,"arrowHit",enemy,hero,2)
    a.tick(d,at,at,shop,species)
    expect(report.mock.calls.some(([k])=>k==="matched")).toBe(false)
    await settle()
    a.tick(d,at+1,at+1,frame,species)
    expect(d.sounding("flight")).toBe(true)
    expect(fetch.mock.calls.filter(([u])=>u.includes("flight-00"))).toHaveLength(1)
    expect(species).not.toHaveBeenCalled()
    expect(fetch.mock.calls.some(([u])=>u.includes("king"))).toBe(false)
    context.currentTime=5
    a.action(at+3000,"slash",hero,enemy)
    a.tick(d,at+3000,at+3000,frame,species)
    expect(d.cursor("flight")).toBe(3)
    const end=at+3000+timing.minimum+timing.grace
    a.tick(d,end,end,frame,species)
    await settle()
    expect(d.cursor("gathering")).toBe(2)
    const boss={...frame,phase:"battle"} as const
    a.tick(d,end+1,end+1,boss,species)
    await settle()
    a.tick(d,end+2,end+2,{...boss,rage:true},species)
    expect(d.sounding("king")).toBe(true)
    for(const field of ["matched","eligible"]) expect(report.mock.calls.filter(([k])=>k===field)).toHaveLength(2)
    const won={...frame,phase:"won",revision:1} as const
    a.tick(d,end+3,end+3,won,species)
    await settle()
    a.tick(d,end+4,end+4,won,species)
    expect(d.sounding("gathering")).toBe(true)
    a.close()
    expect(d.snapshot.state).toBe("Parada")
})

it("reutiliza combate comum para outra espécie e conta os dois encontros",async()=>{
    const {ctx}=fixture(),report=vi.fn()
    const d=new MusicDirector(new AudioMixer(ctx,ctx.destination,vi.fn()))
    const a=new AdventureMusic("necropolis",hero,report)
    for(const t of [0,timing.confirm]) a.tick(d,t,t,frame,()=>"slime",t)
    await settle()
    a.tick(d,2000,2000,frame,()=>"slime")
    a.tick(d,2100,2100,{...frame,phase:"battle"},()=>"slime")
    expect(report.mock.calls.filter(([k])=>k==="matched")).toHaveLength(2)
    expect(report).not.toHaveBeenCalledWith("changes")
    a.close()
})
