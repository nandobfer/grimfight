import {EventEmitter} from "node:events"
import {it,expect,vi,afterEach} from "vitest"
import {scenarios,session} from "./s26Fixture"
import {settle} from "./musicFixture"
import {TowerMusic} from "../../src/game/systems/Audio/TowerMusic"
import {Lifetime} from "../../src/game/tools/Lifetime"
import type {Game} from "../../src/game/scenes/Game"
import type {AudioDirector} from "../../src/game/systems/Audio/AudioDirector"

afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals()})
function setup(theme:string,s22=false){
    vi.stubGlobal("window",new EventTarget())
    const f=session(),events=new EventEmitter(),life=new Lifetime()
    const enemies:{name:string;boss:boolean}[]=[]
    const game={events,appearance:{theme},runProgression:{runId:"test"},roundFlow:{startedRounds:0,isEnding:false},
        enemyTeam:{getChildren:()=>enemies},isDebugSessionActive:()=>false}
    const tower=new TowerMusic(game as unknown as Game,{life,claimResult:()=>false} as unknown as AudioDirector,f.player,s22)
    function fight(name?:string){
        enemies.length=0
        if(name)enemies.push({name,boss:true})
        game.roundFlow.startedRounds++
        events.emit("gamestate","fighting")
    }
    function end(){
        game.roundFlow.isEnding=true
        events.emit("gamestate","idle")
        events.emit("round-resolved","victory")
        game.roundFlow.isEnding=false
    }
    return {...f,game,tower,life,fight,end}
}
it.each(scenarios)("retoma %s sem depender da S22",async(theme,area,species,boss)=>{
    const {player,fetch,context,fight,end,tower,life}=setup(theme)
    await settle()
    expect(player.sounding(area)).toBe(true)
    context.currentTime=2
    fight(species)
    await settle()
    tower.overtime()
    expect(player.sounding(boss)).toBe(true)
    end()
    await settle()
    expect(player.cursor(area)).toBeCloseTo(2)
    fight()
    await settle()
    expect(player.snapshot.key).toBeUndefined()
    expect(fetch.mock.calls.every(([url])=>url.includes(area+"-") || url.includes(boss+"-"))).toBe(true)
    life.dispose()
})
it("muda a arena e intercala um chefe de outra espécie sem consumir a rotação",async()=>{
    const {player,game,tower,life,fight,end}=setup("infernal-throne",true)
    await settle()
    game.appearance.theme="dragons-lair"
    tower.refreshTheme()
    await settle()
    expect(player.sounding("depths")).toBe(true)
    fight()
    await settle()
    expect(player.sounding("tower")).toBe(true)
    tower.overtime()
    await settle()
    expect(player.sounding("lastStand")).toBe(true)
    end()
    fight("seraph")
    await settle()
    expect(player.sounding("angel")).toBe(true)
    end()
    fight()
    await settle()
    expect(player.sounding("steel")).toBe(true)
    life.dispose()
})
