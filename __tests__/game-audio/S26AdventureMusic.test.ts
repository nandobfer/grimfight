import {it,expect,vi,afterEach} from "vitest"
import {scenarios,session} from "./s26Fixture"
import {settle} from "./musicFixture"
import {AdventureMusic} from "../../src/game/systems/Audio/AdventureMusic"
import type {Creature} from "../../src/game/creature/Creature"
import {timing} from "../../src/game/systems/Audio/AdventureMusicState"
import {bossPlan} from "../../src/game/systems/Adventure/Expedition/AdventureBossPlan"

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
