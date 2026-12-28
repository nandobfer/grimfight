import {EventEmitter} from "node:events"
import {it,expect,vi} from "vitest"
import {AdventureFireAudio} from "../../src/game/systems/Adventure/Multiplayer/AdventureFireAudio"
import type {AdventureSession} from "../../src/game/systems/Adventure/Multiplayer/AdventureSession"
import type {Creature} from "../../src/game/creature/Creature"
import type {Game} from "../../src/game/scenes/Game"
import type {FirePhase} from "../../src/game/systems/Audio/FireAbilityAudio"

function setup(owner="yue"){
    const actors=[owner,"zombie"].map(name=>({name,active:true,visible:true,x:20,y:10}) as Creature)
    const phases=new Map<number,FirePhase>()
    const fire={phases,add:vi.fn((p:FirePhase)=>phases.set(p.id,p)),end:vi.fn((id:number)=>phases.delete(id)),clear:()=>phases.clear()}
    const game={events:new EventEmitter(),audioDirector:{fire,sees:()=>true}} as unknown as Game
    const hostAge=vi.fn(()=>12)
    const channel=new AdventureFireAudio(game,{hostAge,host:false} as unknown as AdventureSession,actors)
    const row={key:"fireRayFlow",remaining:150,id:7,actor:0,victim:1}
    const send=(seq:number,rows:unknown[]=[row],phase="start")=>{
        channel.receive({seq,rows,phase,sent:1})
        channel.reveal(new Set(actors))
    }
    return {send,row,actors,fire,hostAge,channel,game}
}
it("omitir o corte por um quadro não autoriza outra preparação ao reaparecer",()=>{
    const {send,row,fire}=setup("fandral")
    const slash={...row,key:"flameSlashDraw",remaining:80}
    send(1,[slash])
    expect(fire.add).toHaveBeenCalledOnce()
    send(2,[],"update")
    expect(fire.phases.size).toBe(0)
    send(3,[slash],"update")
    expect(fire.add).toHaveBeenCalledOnce()
    send(4,[{...slash,id:slash.id+1}])
    expect(fire.add).toHaveBeenCalledTimes(2)
})
it("ao reaparecer, o feixe retoma somente o corpo",()=>{
    const {send,fire}=setup()
    send(1)
    send(2,[],"update")
    send(3,undefined,"update")
    expect(fire.add.mock.calls.map(([phase])=>phase.resumed)).toEqual([false,true])
})
it("preserva vítima e sequência entre snapshots e encerramento confiável",()=>{
    const {send,actors,fire}=setup()
    send(1)
    send(1)
    send(2)
    expect(fire.add).toHaveBeenCalledOnce()
    expect(fire.add.mock.calls[0][0].victim).toBe(actors[1])
    send(4,[],"interrupt")
    send(3)
    expect(fire.phases.size).toBe(0)
})
it("publica início e interrupção mesmo sem mixer e remove listener ao sair",()=>{
    const {actors,game,fire}=setup()
    const send=vi.fn()
    const host=new AdventureFireAudio(game,{host:true,send} as unknown as AdventureSession,actors)
    Object.assign(game,{combatClock:{nowMs:10}})
    const phase:FirePhase={actor:actors[0],victim:actors[1],key:"fireRayFlow",id:8,until:110,resumed:false}
    fire.add(phase)
    game.events.emit("fire-transition",phase,"start")
    expect(send.mock.calls[0][1]).toMatchObject({phase:"start",rows:[{actor:0,victim:1,id:8,remaining:100}]})
    fire.end(8)
    game.events.emit("fire-transition",phase,"interrupt")
    expect(send.mock.calls[1][1]).toMatchObject({phase:"interrupt",rows:[]})
    host.dispose()
    expect(game.events.listenerCount("fire-transition")).toBe(0)
})
it("recusa vítima inexistente, ator incorreto, atraso e ocultação",()=>{
    const {send,row,actors,fire,hostAge}=setup()
    send(1,[{...row,victim:9}])
    send(2,[{...row,actor:1,victim:0}])
    hostAge.mockReturnValueOnce(300)
    send(3)
    actors[1].visible=false
    send(4)
    expect(fire.add).not.toHaveBeenCalled()
    actors[1].visible=true
    send(5,[row],"sync")
    expect(fire.add.mock.calls[0][0].resumed).toBe(true)
})
