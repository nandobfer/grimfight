import {it,expect,vi,afterEach} from "vitest"
import {scenarios,session} from "./s26Fixture"
import {settle} from "./musicFixture"
import {AdventureMusic} from "../../src/game/systems/Audio/AdventureMusic"
import type {Creature} from "../../src/game/creature/Creature"
import {timing} from "../../src/game/systems/Audio/AdventureMusicState"
import {bossPlan} from "../../src/game/systems/Adventure/Expedition/AdventureBossPlan"
import {bossThemes,music} from "../../src/game/systems/Audio/MusicCatalog"

it("confere a espécie e os avisos das referências de escuta",()=>{
    for(const [theme,seed,species,warning] of [
        ["infernal-throne",415,"archdemon","hell-charge"],
        ["celestial-temple",1483,"seraph","light-judgment"],
        ["dragons-lair",108,"elder_dragon","elder-breath"],
        ["dragons-lair",133,"elder_dragon","ember-rain"],
    ] as const){
        const plan=bossPlan({theme,size:"small",floor:1,seed})
        expect.soft(plan.monster,`${theme} ${seed}`).toBe(species)
        expect.soft(plan.attacks).toContain(warning)
    }
})

afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals()})
const battle={phase:"battle",revision:2,near:true,rage:false,shop:false} as const
it("conta a falha mesmo quando o vínculo do Dragão some e flight já toca",async()=>{
    const {player}=session()
    const report=player.reportTheme=vi.fn()
    const a=new AdventureMusic("dragons-lair",{} as Creature,vi.fn())
    const species=()=>"elder_dragon"
    const was=music.wrath.distributable
    try{
        music.wrath.distributable=true
        vi.spyOn(bossThemes,"get").mockReturnValue(undefined)
        for(const t of [0,timing.confirm]){
            a.tick(player,t,t,{...battle,phase:"explore",revision:1},species,t)
            await settle()
        }
        expect(player.sounding("flight")).toBe(true)
        for(const t of [timing.confirm+1,timing.confirm+2])a.tick(player,t,t,battle,species)
        await settle()
        expect(player.sounding("flight")).toBe(true)
        expect(report.mock.calls.map(c=>c.slice(0,2))).toEqual([["boss","eligible"],["boss","selection_failed"]])
    }finally{a.close();music.wrath.distributable=was}
})
it("reconcilia a mesma batalha do Serafim sem duplicar elegibilidade nem confirmação",async()=>{
    const {player,fetch}=session()
    const report=player.reportTheme=vi.fn()
    const a=new AdventureMusic("celestial-temple",{} as Creature,vi.fn())
    const was=music.angel.distributable
    try{
        music.angel.distributable=true
        a.tick(player,1,1,battle,()=>"seraph")
        await settle()
        expect(player.sounding("angel")).toBe(true)
        a.reset()
        expect(player.snapshot.key).toBeUndefined()
        a.tick(player,2,2,{...battle,rage:true},()=>"seraph")
        await settle()
        expect(player.sounding("angel")).toBe(true)
        expect(fetch.mock.calls.filter(([url])=>url.includes("angel-00"))).toHaveLength(2)
        expect(report.mock.calls.map(c=>c[1])).toEqual(["eligible","matched"])
        expect(report.mock.calls[0][2]).toBe(report.mock.calls[1][2])
    }finally{a.close();music.angel.distributable=was}
})
it.each(scenarios)("retoma %s entre encontro comum, portão e vitória",async(theme,area,species,boss)=>{
    const {player,context,fetch}=session()
    const a=new AdventureMusic(theme,{} as Creature,vi.fn())
    const who=vi.fn(()=>species)
    const f={phase:"explore",revision:1,near:false,rage:false,shop:false} as const
    a.tick(player,0,0,f,who,0)
    await settle()
    expect(player.sounding(area)).toBe(true)
    context.currentTime=2
    a.tick(player,timing.confirm,timing.confirm,f,who,timing.confirm)
    await settle()
    expect(player.sounding("flight")).toBe(true)
    const t=timing.confirm+timing.minimum+timing.grace
    a.tick(player,t,t,{...f,near:true},who)
    await settle()
    expect(player.cursor(area)).toBeCloseTo(2)
    expect(who).not.toHaveBeenCalled()
    const battle={...f,phase:"battle"} as const
    a.tick(player,t+1,t+1,battle,who)
    await settle()
    a.tick(player,t+2,t+2,{...battle,rage:true},who)
    expect(player.sounding(boss)).toBe(true)
    expect(fetch.mock.calls.filter(([url])=>url.includes(boss+"-00"))).toHaveLength(1)
    a.tick(player,t+3,t+3,{...f,phase:"won",revision:2},who)
    await settle()
    expect(player.sounding(area)).toBe(true)
    a.close()
})
