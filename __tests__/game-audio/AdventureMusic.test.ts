import {afterEach,expect,it,vi} from "vitest"
import type { Creature } from "../../src/game/creature/Creature"
import { AdventureMusic } from "../../src/game/systems/Audio/AdventureMusic"
import { MusicDirector } from "../../src/game/systems/Audio/MusicDirector"
import { AudioMixer } from "../../src/game/systems/Audio/AudioMixer"
import { adventureCatalog } from "../../src/game/systems/Audio/AdventureMusicCatalog"
import { timing } from "../../src/game/systems/Audio/AdventureMusicState"
import { fixture,settle } from "./musicFixture"

afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals()})
const frame={phase:"explore",revision:0,near:false,shop:false,rage:false} as const
const hero={team:{}} as Creature, enemy={team:{}} as Creature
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
