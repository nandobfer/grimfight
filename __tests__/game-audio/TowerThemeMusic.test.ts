import {afterEach,it,vi,expect} from "vitest"
import {EventEmitter} from "node:events"
import type {Game} from "../../src/game/scenes/Game"
import type {AudioDirector} from "../../src/game/systems/Audio/AudioDirector"
import {TowerMusic} from "../../src/game/systems/Audio/TowerMusic"
import {adventureCatalog} from "../../src/game/systems/Audio/AdventureMusicCatalog"
import {Lifetime} from "../../src/game/tools/Lifetime"
import {settle,thematicFixture} from "./musicFixture"

afterEach(()=>{adventureCatalog.clear();vi.restoreAllMocks();vi.unstubAllGlobals();vi.useRealTimers()})
function setup(s22=false){
    vi.useFakeTimers()
    vi.stubGlobal("window",new EventTarget())
    const f=thematicFixture()
    const events=new EventEmitter(),flow={startedRounds:0,isEnding:false}
    const units:{name:string;boss:boolean}[]=[]
    const appearance={theme:"forgotten-forest"}
    const game={appearance,events,runProgression:{runId:"s24"},roundFlow:flow,enemyTeam:{getChildren:()=>units},isDebugSessionActive:()=>false}
    const audio={life:new Lifetime(),debug:false,claimResult:vi.fn()}
    const tower=new TowerMusic(game as unknown as Game,audio as unknown as AudioDirector,f.player,s22)
    function fight(name?:string){
        units.length=0
        if(name) units.push({name,boss:true})
        flow.startedRounds++
        events.emit("gamestate","fighting")
    }
    return {...f,tower,appearance,fight,end:()=>events.emit("gamestate","idle"),close:()=>audio.life.dispose()}
}
it("retoma a arena e corta as caudas de outra região mesmo sem S22",async()=>{
    const f=setup()
    await settle()
    expect(f.player.sounding("grove")).toBe(true)
    f.context.currentTime=2
    f.fight("ancient_ent")
    await settle()
    expect(f.player.sounding("wrath")).toBe(true)
    f.end()
    await settle()
    expect(f.player.cursor("grove")).toBe(2)
    f.appearance.theme="frozen-cathedral"
    f.tower.arenaChanged()
    expect(f.sources.every(s=>s.stop.mock.calls.length)).toBe(true)
    await settle()
    expect(f.player.sounding("snow")).toBe(true)
    f.fight("glacial_guardian")
    await settle()
    expect(f.player.sounding("frostMarch")).toBe(true)
    expect(f.fetch).not.toHaveBeenCalled()
    f.close()
    expect(vi.getTimerCount()).toBe(0)
})
it("preserva rotação e abandona introdução pendente",async()=>{
    const f=setup(true)
    await settle()
    f.fight()
    await settle()
    expect(f.player.sounding("tower")).toBe(true)
    f.end()
    await settle()
    f.fight("ancient_ent")
    f.end()
    await settle()
    expect(f.player.sounding("grove")).toBe(true)
    f.fight()
    await settle()
    expect(f.player.sounding("steel")).toBe(true)
    f.tower.overtime()
    await settle()
    expect(f.player.sounding("lastStand")).toBe(true)
    f.close()
})
it("descarta a abertura da mata ainda em decodificação",async()=>{
    const f=setup()
    f.appearance.theme="frozen-cathedral"
    f.tower.arenaChanged()
    await settle()
    expect(f.player.sounding("snow")).toBe(true)
    expect(f.sources).toHaveLength(2)
    f.close()
})
