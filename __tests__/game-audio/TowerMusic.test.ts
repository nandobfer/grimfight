import {EventEmitter} from "node:events"
import {afterEach,expect,it,vi} from "vitest"
import {TowerMusic} from "../../src/game/systems/Audio/TowerMusic"
import {MusicDirector} from "../../src/game/systems/Audio/MusicDirector"
import {AudioMixer} from "../../src/game/systems/Audio/AudioMixer"
import {music,towerTitles,type TowerTrack} from "../../src/game/systems/Audio/MusicCatalog"
import {Lifetime} from "../../src/game/tools/Lifetime"
import type {Game} from "../../src/game/scenes/Game"
import type {AudioDirector} from "../../src/game/systems/Audio/AudioDirector"
import {fixture,settle} from "./musicFixture"

afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals()})
function setup(){
    vi.useFakeTimers()
    vi.stubGlobal("window",new EventTarget())
    const {ctx,context,sources,fetch}=fixture()
    const blocks=(Object.keys(towerTitles) as TowerTrack[]).flatMap(k=>music[k].chunks)
    const durations=new WeakMap<ArrayBuffer,number>()
    fetch.mockImplementation(async url=>{
        const block=blocks.find(b=>url.includes(b.file))!
        const data=new ArrayBuffer(block.bytes)
        durations.set(data,(block.frames+2*block.pad)/44100)
        return {ok:true,arrayBuffer:async()=>data}
    })
    context.decodeAudioData.mockImplementation(async data=>({duration:durations.get(data)!}))
    const player=new MusicDirector(new AudioMixer(ctx,ctx.destination,vi.fn()))
    const events=new EventEmitter()
    const flow={startedRounds:0,isEnding:false}
    const game={events,runProgression:{runId:"first"},roundFlow:flow,playerLives:2,
        isDebugSessionActive:()=>false,enemyTeam:{getChildren:():{name:string;boss:boolean}[]=>[]}}
    const audio={life:new Lifetime(),debug:false,claimResult:vi.fn((_:string,start:()=>boolean)=>start())}
    const counts=vi.fn()
    events.on("tower-music",counts)
    const tower=new TowerMusic(game as unknown as Game,audio as unknown as AudioDirector,player)
    function fight(){
        flow.isEnding=false
        flow.startedRounds++
        events.emit("gamestate","fighting")
    }
    function end(outcome:string){
        flow.isEnding=true
        events.emit("gamestate","idle")
        events.emit("round-resolved",outcome)
        events.emit("gamestate","idle")
    }
    return {game,audio,player,tower,context,sources,fetch,counts,fight,end}
}

it("uma falha de saída devolve a confirmação ao efeito curto",async()=>{
    const {fight,end,audio,player,context,tower}=setup()
    await settle()
    fight()
    await settle()
    const create=context.createBufferSource
    context.createBufferSource=()=> {
        const node=create()
        node.start.mockImplementationOnce(()=>{throw Error("output")})
        context.createBufferSource=create
        return node
    }
    end("victory")
    await settle()
    expect(audio.claimResult).toHaveReturnedWith(false)
    expect(player.snapshot.key).toBe("before")
    tower.close()
})

it("alterna após início, retoma e separa as duas resoluções",async()=>{
    const {context,sources,player,game,audio,fight,end,tower,counts}=setup()
    await settle()
    context.currentTime=2
    fight()
    await settle()
    expect(player.snapshot.key).toBe("tower")
    context.currentTime=3
    end("victory")
    expect(player.snapshot.key).toBe("ascent")
    game.events.emit("round-resolved","victory")
    expect(audio.claimResult).toHaveBeenCalledTimes(1)
    sources.at(-1)?.onended?.()
    await settle()
    expect(player.snapshot).toMatchObject({key:"before",position:2})
    fight()
    await settle()
    expect(player.snapshot.key).toBe("steel")
    end("defeat")
    expect(player.snapshot.key).toBe("breath")
    fight()
    await settle()
    expect(player.snapshot).toMatchObject({key:"tower",position:1})
    tower.overtime()
    await settle()
    expect(player.snapshot.key).toBe("lastStand")
    expect(counts.mock.calls.filter(([k])=>k==="played")).toHaveLength(3)
    audio.life.dispose()
    expect(player.snapshot.key).toBeUndefined()
    expect(vi.getTimerCount()).toBe(0)
})

it("fim imediato não consome a rotação nem toca o resultado após a carga",async()=>{
    const {fight,end,audio,player,tower}=setup()
    fight()
    end("defeat")
    await settle()
    expect(audio.claimResult).not.toHaveBeenCalled()
    expect(player.snapshot.key).toBe("before")
    fight()
    await settle()
    expect(player.snapshot.key).toBe("tower")
    player.pause(true,true)
    end("victory")
    player.pause(false,true)
    await settle()
    expect(player.snapshot.key).toBe("before")
    expect(player.ready("ascent")).toBe(true)
    tower.close()
})

it("a decodificação após reativar só vale para a próxima vitória",async()=>{
    const {fight,end,audio,player,context,tower}=setup()
    await settle()
    player.pause(true,true)
    const decode=context.decodeAudioData.getMockImplementation()!
    let release!:()=>void
    const waiting=new Promise<void>(resolve=>{release=resolve})
    context.decodeAudioData.mockImplementation(async data=>{
        if (data.byteLength===music.ascent.chunks[0].bytes) await waiting
        return decode(data)
    })
    player.pause(false,true)
    await settle()
    fight()
    await settle()
    end("victory")
    release()
    await settle()
    expect(audio.claimResult).not.toHaveBeenCalled()
    expect(player.snapshot.key).toBe("before")
    expect(player.ready("ascent")).toBe(true)
    fight()
    await settle()
    end("victory")
    expect(audio.claimResult).toHaveBeenCalledOnce()
    expect(player.snapshot.key).toBe("ascent")
    tower.close()
})

it("a cauda da vitória não cancela o próximo carregamento",async()=>{
    const {fight,end,player,sources,tower}=setup()
    await settle()
    fight()
    await settle()
    end("victory")
    const last=sources.at(-1)!
    fight()
    last.onended?.()
    await settle()
    expect(player.snapshot).toMatchObject({state:"Tocando",key:"steel"})
    tower.close()
})

it("resolução vencida não reclama o sinal e o chefe genérico mantém a faixa na prorrogação",async()=>{
    const {game,fight,player,tower,audio}=setup()
    game.enemyTeam.getChildren=()=>[{name:"slime",boss:true}]
    await settle()
    fight()
    await settle()
    expect(player.snapshot.key).toBe("lastStand")
    tower.overtime()
    game.roundFlow.isEnding=true
    game.events.emit("gamestate","idle")
    vi.advanceTimersByTime(1000)
    game.events.emit("round-resolved","victory")
    expect(audio.claimResult).not.toHaveBeenCalled()
    expect(player.snapshot.key).toBe("before")
    tower.close()
})

it("a última vida usa a faixa completa e o novo jogo não herda o cursor",async()=>{
    const {game,context,fight,end,player,tower,sources}=setup()
    await settle()
    context.currentTime=2
    fight()
    await settle()
    game.playerLives=1
    end("defeat")
    game.runProgression.runId="second"
    game.events.emit("gameover")
    await settle()
    expect(player.snapshot.key).toBe("breath")
    expect(sources.at(-1)?.start.mock.calls[0][0]).toBeGreaterThan(context.currentTime)
    fight()
    await settle()
    expect(player.snapshot).toMatchObject({key:"tower",position:0})
    tower.close()
})

it("pausa cancela resultado; debug e falha não ressuscitam a luta",async()=>{
    const {fight,end,audio,player,tower,fetch}=setup()
    await settle()
    fight()
    await settle()
    end("victory")
    player.gamePause(true)
    player.gamePause(false)
    await settle()
    expect(player.snapshot.key).toBe("before")
    tower.audition(true)
    audio.debug=true
    fight()
    end("defeat")
    audio.debug=false
    fetch.mockRejectedValueOnce(Error("offline"))
    tower.audition(false)
    await settle()
    expect(player.snapshot.state).toContain("Falha")
    player.retry()
    await settle()
    expect(player.snapshot).toMatchObject({key:"before",state:"Tocando"})
    tower.close()
})
