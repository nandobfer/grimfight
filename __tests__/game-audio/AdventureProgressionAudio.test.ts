import { expect, it, vi } from "vitest"
import { fixture, settle } from "../support/audioFixture"
import { raised } from "../../src/game/systems/Audio/ProgressionAudio"
import { AdventureExpedition } from "../../src/game/systems/Adventure/Expedition/AdventureExpedition"
import type { Formation } from "../../src/game/systems/Adventure/Party/AdventureParty"
vi.mock("phaser", async () => (await import("../support/fakePhaser")).fakePhaserModule)
await import("../support/fakePhaser")
// Initialize registries in the same order as the scene entry point.
await import("../../src/game/scenes/Game")
const { ExpeditionRuntime } = await import("../../src/game/systems/Adventure/Expedition/ExpeditionRuntime")
const { AdventureReplication } = await import("../../src/game/systems/Adventure/Multiplayer/AdventureReplication")
const { AdventureScene } = await import("../../src/game/scenes/AdventureScene")
const { AdventureEconomyReplication } = await import("../../src/game/systems/Adventure/Multiplayer/AdventureEconomyReplication")

it("não aplica crédito atrasado de outro andar mesmo com revisão superior", () => {
    const current = {revision: 1}
    const economy = Object.assign(Object.create(AdventureEconomyReplication.prototype), {
        local:{encounter:{playerId:"guest"}}, config:{floor:2}, current,
    })
    economy.apply({floor:1,revision:30,wallet:{playerId:"guest"}})
    expect(economy.current).toBe(current)
})

it.each(["cancel","ready"])("voto %s sem entrada efetiva não convoca combate", action => {
    const flow = new AdventureExpedition()
    flow.call(["host"],0,"solo")
    const start = vi.fn()
    const host = Object.assign(Object.create(ExpeditionRuntime.prototype), {
        flow, game:{combatClock:{nowMs:0},audioDirector:{progression:{start}}},
        place:()=>false, composition:()=>"solo", sync:vi.fn(),
    })
    host.vote("host",[flow.revision,action])
    expect(flow.phase).toBe("explore")
    expect(start).not.toHaveBeenCalled()
})

function replica(director?: ReturnType<typeof fixture>["director"]) {
    const progression = { cancel: vi.fn(), start: vi.fn(), victory: vi.fn() }
    const suppressedResult = vi.fn()
    const flow = new AdventureExpedition()
    const runtime = Object.assign(Object.create(ExpeditionRuntime.prototype), {
        game: {audioDirector:director ?? {progression,resetProgression:progression.cancel,suppressedResult}}, config:{floor:2}, flow, resolved:-1,
        room:vi.fn(), plan:{monster:"slime"}, economy:{local:{seat:1}}, sound:{cancel:vi.fn(), restore:vi.fn()},
    }) as InstanceType<typeof ExpeditionRuntime>
    return {progression, runtime, suppressedResult}
}

it("confirma entrada e vitória uma vez, descartando histórico e outro andar", () => {
    const {progression,runtime} = replica()
    const battle = {floor:2,revision:2,phase:"battle",transition:"battle"}
    const won = {floor:2,revision:3,phase:"won",transition:"won"}
    runtime.apply({...battle,floor:1})
    runtime.apply(battle)
    runtime.apply(battle)
    runtime.apply(won)
    runtime.apply(battle)
    runtime.apply(won)
    expect(progression.start).toHaveBeenCalledExactlyOnceWith(2)
    expect(progression.victory).toHaveBeenCalledExactlyOnceWith(true)
})

it("salvamento vencido e reconexão apenas recompõem o estado", () => {
    const {progression,runtime,suppressedResult} = replica()
    runtime.apply({floor:2,revision:2,phase:"battle",transition:"restore"})
    runtime.apply({floor:2,revision:3,phase:"won",transition:"restore"})
    runtime.apply({floor:2,revision:3,phase:"won",transition:"won"})
    expect(progression.cancel).toHaveBeenCalledTimes(2)
    expect(suppressedResult.mock.calls).toEqual([["restore"],["repeat"]])
    expect(progression.start).not.toHaveBeenCalled()
    expect(progression.victory).not.toHaveBeenCalled()
})

it("aceita a vitória nova depois de restaurar uma batalha", () => {
    const {progression,runtime,suppressedResult} = replica()
    runtime.apply({floor:2,revision:2,phase:"battle",transition:"restore"})
    runtime.apply({floor:2,revision:3,phase:"won",transition:"won"})
    expect(progression.victory).toHaveBeenCalledOnce()
    expect(suppressedResult).not.toHaveBeenCalled()
})

it("reproduz no convidado as transições e o crédito publicados pelo anfitrião sem áudio", async () => {
    const {director,scene,sources,events} = fixture()
    scene.isAdventureReplica = true
    await settle()
    vi.useFakeTimers()
    let replication: InstanceType<typeof AdventureReplication> | undefined
    try {
        const metrics = vi.fn()
        events.on("audio-metric",metrics)
        const {runtime} = replica(director)
        const config = {floor:2}, encounter = {playerId:"guest"}
        const world = {sync:vi.fn()}
        const guest = Object.assign(Object.create(AdventureEconomyReplication.prototype),{
            config, world, game:{audioDirector:director,events,playerTeam:{activeTraits:[]}}, counter:0,
            local:{encounter,unit:{attributes:{damage:{reset:vi.fn()},power:{reset:vi.fn()}}}},
            formation:{apply:()=>true}, halt:vi.fn(), publish:vi.fn(),
        })
        const session = {
            host:true,
            onPacket:vi.fn(),
            lobby:{find:()=>({online:true})},
            send(kind:string, data:unknown, fast:boolean, to?:string) {
                if (fast || (to !== undefined && to !== "guest")) return
                if (kind === "expedition") runtime.apply(structuredClone(data))
                if (kind === "economy-state") guest.receive("host",kind,structuredClone(data))
            },
        }
        const participant = {encounter,controller:{browsing:false},unit:{
            active:true, items:[], name:"maximus", speed:1, abilityName:"Shield",
            calculateAttackRange:()=>1, getAbilityDescription:()=>"",
        }}
        const progress = {level:1}
        const economy = Object.assign(Object.create(AdventureEconomyReplication.prototype),{
            config, world, session, party:[participant], sent:new Map(), gear:{temporary:()=>[]},
            formation:{npc:new Map(),snapshot:()=>({...progress,total:progress.level*100,members:[]})},
            authority:{revision:1,panels:new Map(),sequences:new Map(),prize:vi.fn(),takeFalls:()=>[],
                players:new Map([["guest",{playerId:"guest",gold:0,equipped:[]}]])},
        })
        const flow = new AdventureExpedition()
        const team = {getChildren:()=>[]}
        const host = Object.assign(Object.create(ExpeditionRuntime.prototype),{
            config, session, economy, flow, channels:new Map(), commonEffects:new Map(),
            game:{combatClock:{nowMs:0},enemyTeam:team,playerTeam:team},
            party:{people:[participant],humans:[participant],npc:new Map(),experience:{progress},flushExperience:()=>{progress.level+=3},
                difficultyGroup:()=>({humans:[participant],npcs:[]})},
            king:{baseMaxHealth:1,baseAttackDamage:1,baseAbilityPower:1,body:{},refreshStats:vi.fn(),
                setActive:vi.fn().mockReturnThis(),setVisible:vi.fn(),teleportTo:vi.fn()},
            group:{begin:vi.fn(),finish:vi.fn(),alive:()=>false,rotation:{carrier:{}},vitality:()=>({health:0,max:1})},
            boss:{sequence:0}, plan:{title:"Slime"}, gate:{activate:vi.fn()}, center:{x:1,y:1},
            place:()=>true, composition:()=>"group", deliver:()=>false, silence:vi.fn(), room:vi.fn(),
            raise:vi.fn(), markers:{clear:vi.fn()}, effects:{clear:vi.fn()},
        })
        economy.expedition = host
        type Args = ConstructorParameters<typeof AdventureReplication>
        replication = new AdventureReplication(
            session as unknown as Args[0], {events:{on:vi.fn(),off:vi.fn()},enemyTeam:team} as unknown as Args[1],
            [], {} as Args[3], vi.fn(), vi.fn(), vi.fn(), vi.fn(), vi.fn(), economy,
        )
        // Only the map and world frame are unrelated to expedition and economy delivery.
        Object.assign(replication, {memory:vi.fn(),snapshot:vi.fn()})
        const reconnect = () => session.onPacket("host",{kind:"sync",data:"guest"},false)
        economy.sync("guest")
        flow.call(["guest"],0,"group")
        host.vote("guest",[flow.revision,"ready"])
        const voices = () => [...director.mixer!.voices].map(v=>v.key)
        expect(voices()).toEqual(["roundStart"])
        reconnect()
        expect(sources).toHaveLength(1)
        sources[0].onended?.()
        host.tick(16)
        await vi.runAllTimersAsync()
        expect(voices()).toEqual(["roundVictory","levelUp","floorClear","reward"])
        expect(metrics).toHaveBeenCalledWith("level_grouped",1)
        expect(metrics).not.toHaveBeenCalledWith("result_restored",1)
        reconnect()
        await vi.runAllTimersAsync()
        expect(metrics.mock.calls.filter(([key]) => key === "result_restored")).toHaveLength(1)
        expect(sources).toHaveLength(5)
        for (const source of sources) expect(source.start).toHaveBeenCalledOnce()
    } finally {
        replication?.dispose()
        director.dispose()
        vi.useRealTimers()
        vi.unstubAllGlobals()
    }
})

it.each([true,false])("quadro integral distingue encerramento ao vivo: %s",liveEnd=>{
    const defeat=vi.fn(), reset=vi.fn()
    const net=Object.assign(Object.create(AdventureReplication.prototype),{
        session:{},game:{},sight:{geo:{doors:[]}}, transitions:{accept:()=>true},frames:{accept:()=>false},
        combat:{resetAudio:vi.fn()},special:{resetSummonAudio:vi.fn()},fire:{reset},defeat,
    })
    net.apply({full:true, halt:false,end:true,liveEnd,actors:[],shots:[],doors:[],seq:1},false)
    expect(defeat).toHaveBeenCalledExactlyOnceWith(liveEnd)
    expect(reset).toHaveBeenCalledOnce()
})

it("soma saltos e companheiros conhecidos somente em crédito incremental", () => {
    const receipt = (revision:number, level:number, npc:number) => ({
        revision, formation:{level,total:revision, members:[{serial:1,level:npc}]} as Formation,
    })
    const old=receipt(1,1,1), next=receipt(2,3,2)
    expect(raised(undefined,next)).toBe(0)
    expect(raised(old,next)).toBe(3)
    expect(raised(old,receipt(2,1,2))).toBe(1)
    expect(raised(old,receipt(2,1,1))).toBe(0)
    expect(raised(old,{...next,full:true})).toBe(0)
    expect(raised(next,next)).toBe(0)
    expect(raised(next,old)).toBe(0)
    next.formation.members[0].serial=2
    expect(raised(old,next)).toBe(2)
})

it("aguarda o último humano e a recuperação; confirma o fim antes de idle e pausa", async () => {
    const terminal = vi.fn(), pause = vi.fn(), changeState = vi.fn(), close=vi.fn()
    const unit = {active:true, adventureCombat:{revival:true}}
    const scene = Object.assign(Object.create(AdventureScene.prototype), {
        encounter:{phase:"playing",finish:vi.fn()}, party:[{unit}], hero:unit, living:[],
        expedition:{defeat:vi.fn()}, audioDirector:{terminal,adventureMusic:{close}}, rig:{hide:vi.fn()},
        syncIndicators:vi.fn(), controls:{clear:vi.fn()}, changeState, disposeRoundResources:vi.fn(),
        scene:{pause}, publish:vi.fn(),
    })
    scene.finishRound()
    unit.active=false
    scene.finishRound()
    expect(terminal).not.toHaveBeenCalled()
    unit.adventureCombat.revival=false
    scene.finishRound()
    expect(terminal).toHaveBeenCalledOnce()
    expect(terminal).toHaveBeenCalledBefore(close)
    expect(pause).not.toHaveBeenCalled()
    await Promise.resolve()
    expect(changeState).toHaveBeenCalledWith("idle")
    expect(close).toHaveBeenCalledBefore(changeState)
    expect(pause).toHaveBeenCalledOnce()
})
