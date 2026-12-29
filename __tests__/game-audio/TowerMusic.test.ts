import {EventEmitter} from "node:events"
import {afterEach,expect,it,vi} from "vitest"
import {TowerMusic} from "../../src/game/systems/Audio/TowerMusic"
import {MusicDirector} from "../../src/game/systems/Audio/MusicDirector"
import {MusicPlayer} from "../../src/game/systems/Audio/MusicPlayer"
import {AudioMixer} from "../../src/game/systems/Audio/AudioMixer"
import {music,towerTitles,type TowerTrack} from "../../src/game/systems/Audio/MusicCatalog"
import {Lifetime} from "../../src/game/tools/Lifetime"
import type {Game} from "../../src/game/scenes/Game"
import type {AudioDirector} from "../../src/game/systems/Audio/AudioDirector"
import {fixture,regionalFixture,settle} from "./musicFixture"
import {adventureCatalog} from "../../src/game/systems/Audio/AdventureMusicCatalog"

afterEach(()=>{adventureCatalog.clear();vi.restoreAllMocks();vi.useRealTimers();vi.unstubAllGlobals()})
function setup(regional=false){
    vi.useFakeTimers()
    vi.stubGlobal("window",new EventTarget())
    const {ctx,context,sources,fetch}=regional?regionalFixture():fixture()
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
    const game={events,appearance:{theme:regional?"necropolis":"dark-dungeon"},runProgression:{runId:"first"},roundFlow:flow,playerLives:2,
        isDebugSessionActive:()=>false,enemyTeam:{getChildren:():{name:string;boss:boolean}[]=>[]}}
    const audio={life:new Lifetime(),debug:false,claimResult:vi.fn((_:string,start:()=>boolean)=>start())}
    const counts=vi.fn()
    events.on("tower-music",counts)
    const tower=new TowerMusic(game as unknown as Game,audio as unknown as AudioDirector,player,!regional)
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
    return {game,audio,player,tower,ctx,context,sources,fetch,counts,fight,end}
}

it("mantém a expectativa na pausa e libera a escolha para a próxima preparação",async()=>{
    const {game,player,tower,fight,end}=setup(true)
    const report=vi.fn()
    game.events.on("music-s25",report)
    const previous=[music.sepulchre.distributable,music.condemned.distributable]
    try {
        game.appearance.theme="dark-dungeon"
        tower.themeChanged()
        music.sepulchre.distributable=music.condemned.distributable=true
        const selector=vi.spyOn(adventureCatalog,"explore").mockReturnValue("condemned")
        game.appearance.theme="necropolis"
        tower.themeChanged()
        await settle()
        expect(player.sounding("condemned")).toBe(true)
        player.gamePause(true)
        player.gamePause(false)
        await settle()
        expect(player.sounding("condemned")).toBe(true)
        fight()
        expect(report.mock.calls.map(([event])=>event)).toEqual(["enter","cancel","enter","exit"])
        selector.mockRestore()
        end("victory")
        await settle()
        expect(player.sounding("sepulchre")).toBe(true)
        expect(report.mock.calls.at(-1)).toEqual(["start","necropolis_region"])
        tower.close()
    } finally {
        [music.sepulchre.distributable,music.condemned.distributable]=previous
    }
})

it("mede a região real se a preparação escolher a faixa errada ou a convencional",async()=>{
    const {game,player,tower}=setup(true)
    const report=vi.fn()
    game.events.on("music-s25",report)
    const previous=music.drowned.distributable
    try {
        music.drowned.distributable=true
        const select=vi.spyOn(adventureCatalog,"explore").mockReturnValue("condemned")
        game.appearance.theme="abyssal-void"
        tower.themeChanged()
        await settle()
        expect(player.sounding("condemned")).toBe(true)
        select.mockReturnValue(undefined)
        game.appearance.theme="dark-dungeon"
        tower.themeChanged()
        game.appearance.theme="abyssal-void"
        tower.themeChanged()
        expect(player.snapshot.key).toBeUndefined()
        tower.close()
        expect(report.mock.calls).toEqual([
            ["enter","abyss_region"],["exit","abyss_region"],
            ["enter","abyss_region"],["exit","abyss_region"]
        ])
    } finally {music.drowned.distributable=previous}
})

it("sem S22, o Rei Esqueleto não antecipa nem toca a gravação da Aventura",async()=>{
    const {game,player,tower,fight,fetch}=setup(true)
    adventureCatalog.clear()
    game.appearance.theme="dark-dungeon"
    game.enemyTeam.getChildren=()=>[{name:"skeleton_king",boss:true}]
    tower.themeChanged()
    await settle()
    fight()
    await settle()
    expect(player.snapshot.key).toBeUndefined()
    expect(fetch).not.toHaveBeenCalled()
    tower.close()
})

it("sem S22, alterna preparações, preserva cursor e escolhe apenas a espécie promovida",async()=>{
    const {tower,game,player,context,fight,end,audio,fetch}=setup(true)
    await settle()
    expect(player.sounding("sepulchre")).toBe(true)
    context.currentTime=2
    tower.audition(true)
    tower.audition(false)
    await settle()
    expect(player.cursor("sepulchre")).toBe(2)
    game.enemyTeam.getChildren=()=>[{name:"skeleton_necromancer",boss:true}]
    fight()
    expect(player.snapshot.key).toBeUndefined()
    end("victory")
    await settle()
    expect(player.sounding("condemned")).toBe(true)
    game.enemyTeam.getChildren=()=>[{name:"lich",boss:true}]
    fight()
    tower.overtime()
    await settle()
    expect(player.sounding("nightLord")).toBe(true)
    end("defeat")
    await settle()
    expect(player.cursor("sepulchre")).toBe(2)
    game.appearance.theme="abyssal-void"
    tower.themeChanged()
    await settle()
    expect(player.sounding("drowned")).toBe(true)
    game.enemyTeam.getChildren=()=>[{name:"devourer",boss:true}]
    fight()
    await settle()
    expect(player.sounding("awakening")).toBe(true)
    expect(audio.claimResult).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
    tower.close()
})

it("detecta perda do cursor pelo bloco e offset agendados",async()=>{
    const {tower,player,context,counts,sources}=setup()
    await settle()
    context.currentTime=7
    player.pause(true,true)
    const start=MusicPlayer.prototype.start
    vi.spyOn(MusicPlayer.prototype,"start").mockImplementationOnce(function(this:MusicPlayer){
        start.call(this,0)
    })
    player.pause(false,true)
    await settle()
    expect(sources[2].start.mock.calls[0][1]).toBe(music.before.chunks[0].pad/music.before.rate)
    expect(counts.mock.calls.filter(([key])=>key==="intro_restart")).toHaveLength(1)
    tower.close()
})

it("mede fontes simultâneas da mesma música e exclui blocos contíguos e fade entre músicas",async()=>{
    const {tower,ctx,counts,fight}=setup()
    await settle()
    const overlaps=()=>counts.mock.calls.filter(([key])=>key==="overlap")
    fight()
    await settle()
    expect(overlaps()).toHaveLength(0)
    expect(counts).toHaveBeenCalledWith("eligible",1,1)
    expect(counts).toHaveBeenCalledWith("played",1,1)
    const duplicate=new MusicPlayer("tower",ctx,ctx.destination,vi.fn(),vi.fn(),vi.fn(),false,undefined,undefined,true)
    duplicate.start()
    await settle()
    expect(overlaps()).toHaveLength(1)
    duplicate.dispose()
    tower.close()
})

it("recupera preparação após 503 sem evento online e cancela a tentativa ao sair",async()=>{
    const {player,tower,context,fetch}=setup()
    await settle()
    context.currentTime=7
    tower.audition(true)
    fetch.mockResolvedValueOnce({ok:false,arrayBuffer:async()=>new ArrayBuffer(0)})
    tower.audition(false)
    await settle()
    expect(player.snapshot.state).toContain("Falha")
    await vi.advanceTimersByTimeAsync(1500)
    expect(player.snapshot).toMatchObject({key:"before",position:7,state:"Tocando"})
    tower.audition(true)
    fetch.mockRejectedValueOnce(Error("503"))
    tower.audition(false)
    await settle()
    tower.close()
    expect(vi.getTimerCount()).toBe(0)
})

it("a luta cancela a recuperação de preparação",async()=>{
    const {player,tower,fetch,fight}=setup()
    await settle()
    tower.audition(true)
    fetch.mockRejectedValueOnce(Error("503"))
    tower.audition(false)
    await settle()
    expect(player.snapshot.state).toContain("Falha")
    fight()
    await settle()
    expect(vi.getTimerCount()).toBe(0)
    await vi.advanceTimersByTimeAsync(1500)
    expect(player.snapshot).toMatchObject({key:"tower",state:"Tocando"})
    tower.close()
})

it("detecta reinício indevido na recuperação automática da primeira preparação, sem pausa",async()=>{
    const {player,tower,fetch,sources,context,counts}=setup()
    await settle()
    context.currentTime=sources[1].start.mock.calls[0][0]+1
    fetch.mockRejectedValueOnce(Error("503"))
    sources[0].onended?.()
    await settle()
    expect(player.snapshot.position).toBe(context.currentTime)
    const start=MusicPlayer.prototype.start
    const attempt=vi.spyOn(MusicPlayer.prototype,"start").mockImplementationOnce(function(this:MusicPlayer){
        start.call(this,0)
    })
    await vi.advanceTimersByTimeAsync(1500)
    expect(attempt).toHaveBeenCalledWith(context.currentTime)
    expect(player.snapshot).toMatchObject({key:"before",position:0,state:"Tocando"})
    expect(counts.mock.calls.filter(([key])=>key==="intro_restart")).toHaveLength(1)
    tower.close()
})

it("recupera o bloco da luta a partir do cursor ouvido sem duplicar a cobertura",async()=>{
    const {player,tower,fetch,fight,sources,context,counts}=setup()
    await settle()
    fight()
    await settle()
    const opening=sources.at(-2)!
    const [at,offset]=sources.at(-1)!.start.mock.calls[0]
    context.currentTime=at+1
    fetch.mockRejectedValueOnce(Error("503"))
    opening.onended?.()
    await settle()
    expect(player.snapshot.state).toContain("Falha")
    await vi.advanceTimersByTimeAsync(1500)
    expect(player.snapshot).toMatchObject({key:"tower",position:at+1,state:"Tocando"})
    expect(sources.at(-2)!.start.mock.calls[0][1]).toBeCloseTo(offset+1)
    expect(counts.mock.calls.filter(([key])=>key==="played")).toHaveLength(1)
    expect(counts.mock.calls.some(([key])=>key==="intro_restart")).toBe(false)
    tower.close()
})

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
