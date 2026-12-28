import {it,expect,vi} from "vitest"
import {DungeonAudio} from "../../src/game/systems/Audio/DungeonAudio"
import {BossStrikeAudio} from "../../src/game/systems/Audio/BossStrikeAudio"
import type {Creature} from "../../src/game/creature/Creature"
import type {Game} from "../../src/game/scenes/Game"
import type {AudioDirector} from "../../src/game/systems/Audio/AudioDirector"

function replica(){
    const audio={life:{add:vi.fn(),on:vi.fn()},play:vi.fn(),layer:vi.fn(),dungeonMetric:vi.fn(),audible:()=>true,canHear:()=>true}
    const game={game:{},audioDirector:audio,appearance:{theme:"dark-dungeon"},isAdventureReplica:true,combatClock:{nowMs:0,speed:1}}
    const actor={scene:game,active:true,visible:true,health:100,x:0,y:0} as unknown as Creature
    Object.assign(audio,{hero:actor})
    return {audio,game,actor}
}
it("só acumula posições aceitas; previsão, teleporte e sincronização não geram passos",()=>{
    const {audio,game,actor}=replica()
    const d=new DungeonAudio(game as unknown as Game,audio as unknown as AudioDirector)
    for(const x of [0,10,20,30,30,160,170]){
        d.walk(actor,x,0)
        actor.x+=90
        d.tick(false,actor)
    }
    d.resetSteps()
    d.walk(actor,200,0,true)
    d.walk(actor,241,0)
    d.tick(false,actor)
    expect(audio.play.mock.calls.map(c=>c[0])).toEqual(["stoneStep"])
})
it("descarta avisos ocultos, atrasos, repetições e resoluções anteriores à ressincronização",()=>{
    const {audio,game,actor}=replica()
    const d=new BossStrikeAudio()
    const s={kind:0,origin:actor,points:[actor],radius:50,angle:0,length:0,duration:800,remaining:800}
    const key="royal-strike"
    actor.visible=false
    d.update(actor,key,s,1)
    actor.visible=true
    d.update(actor,key,s,2,true)
    d.restore()
    d.update(actor,key,s,2,true)
    d.update(actor,key,s,1)
    d.resolve(actor,key,s,1)
    expect(audio.play).not.toHaveBeenCalled()
    d.update(actor,key,s,3)
    d.update(actor,key,s,3)
    game.combatClock.nowMs=1800
    d.resolve(actor,key,s,3)
    expect(audio.play.mock.calls.map(c=>c[0])).toEqual(["royal-strike-warning"])
})
