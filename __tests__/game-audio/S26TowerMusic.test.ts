import {EventEmitter} from "node:events"
import {it,expect,vi,afterEach} from "vitest"
import {scenarios,session} from "./s26Fixture"
import {settle} from "./musicFixture"
import {TowerMusic} from "../../src/game/systems/Audio/TowerMusic"
import {adventureCatalog} from "../../src/game/systems/Audio/AdventureMusicCatalog"
import {bossThemes,music} from "../../src/game/systems/Audio/MusicCatalog"
import {Lifetime} from "../../src/game/tools/Lifetime"
import type {Game} from "../../src/game/scenes/Game"
import type {AudioDirector} from "../../src/game/systems/Audio/AudioDirector"

afterEach(()=>{adventureCatalog.clear();vi.restoreAllMocks();vi.unstubAllGlobals()})
function setup(theme:string,s22=false){
    vi.stubGlobal("window",new EventTarget())
    const f=session(),events=new EventEmitter(),life=new Lifetime()
    const enemies:{name:string;boss:boolean}[]=[]
    const game={events,appearance:{theme},runProgression:{runId:"test"},roundFlow:{startedRounds:0,isEnding:false},
        enemyTeam:{getChildren:()=>enemies},isDebugSessionActive:()=>false}
    const audio={life,debug:false,claimResult:()=>false}
    const tower=new TowerMusic(game as unknown as Game,audio as unknown as AudioDirector,f.player,s22)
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
    return {...f,game,tower,life,fight,end,audio}
}
it("reavalia o Covil quando a validação termina depois de fechar o debug",async()=>{
    const {audio,tower,player,life,game}=setup("dark-dungeon",true)
    vi.mocked(adventureCatalog.available).mockRestore()
    game.appearance.theme="dragons-lair"
    const files=music.depths.chunks.map(b=>({name:b.file.slice(6),size:b.bytes,
        arrayBuffer:async()=>Uint8Array.from(Buffer.from(b.hash,"hex")).buffer} as File))
    let release!:()=>void
    const gate=new Promise<void>(resolve=>{release=resolve})
    const hash=files[0].arrayBuffer
    files[0].arrayBuffer=async()=>{await gate;return hash()}
    // Crypto exists only around the import: the empty transport blocks would fail the loader's hash check.
    const crypto={subtle:{digest:async (_:string,bytes:ArrayBuffer)=>bytes}}
    vi.stubGlobal("crypto",crypto)
    tower.audition(true)
    audio.debug=true
    const pending=adventureCatalog.verify(files,new AbortController().signal)
    audio.debug=false
    tower.audition(false)
    vi.stubGlobal("crypto",undefined)
    await settle()
    expect(player.sounding("before")).toBe(true)
    vi.stubGlobal("crypto",crypto)
    release()
    expect(await pending).toBe(true)
    vi.stubGlobal("crypto",undefined)
    await settle()
    expect(player.sounding("depths")).toBe(true)
    life.dispose()
})
it.each([false,true])("respeita a disponibilidade da S22 para o Rei Esqueleto: %s",async s22=>{
    const {player,fetch,fight,life}=setup("dark-dungeon",s22)
    fight("skeleton_king")
    await settle()
    expect(player.sounding("king")).toBe(s22)
    expect(fetch.mock.calls.some(([url])=>url.includes("king-"))).toBe(s22)
    life.dispose()
})
it.each([false,true])("conta uma falha por rodada mesmo após fechar o debug, com S22: %s",async s22=>{
    const {player,fight,end,tower,audio,life,game}=setup("dark-dungeon",s22)
    const report=vi.fn()
    game.events.on("music-s26",report)
    const was=music.dragon.distributable
    try{
        music.dragon.distributable=true
        vi.spyOn(bossThemes,"get").mockReturnValue(undefined)
        fight("elder_dragon")
        await settle()
        expect(player.snapshot.key).toBe(s22?"lastStand":undefined)
        expect(report.mock.calls.map(c=>c[1])).toEqual(["eligible","selection_failed"])
        tower.audition(true)
        audio.debug=true
        player.select("gathering")
        await settle()
        audio.debug=false
        tower.audition(false)
        await settle()
        expect(player.snapshot.key).toBe(s22?"lastStand":undefined)
        expect(report.mock.calls.map(c=>c[1])).toEqual(["eligible","selection_failed"])
        end()
        fight("elder_dragon")
        await settle()
        expect(report.mock.calls.map(c=>c[1])).toEqual(["eligible","selection_failed","eligible","selection_failed"])
        expect(report.mock.calls[2][2]).not.toBe(report.mock.calls[0][2])
    }finally{life.dispose();music.dragon.distributable=was}
})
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
    tower.arenaChanged()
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
