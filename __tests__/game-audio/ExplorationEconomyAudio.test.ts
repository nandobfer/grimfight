import {expect,it,vi} from "vitest"
const runtime=await vi.hoisted(async()=>{
    const {createPhaserRuntimeStub}=await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis,{Phaser:createPhaserRuntimeStub()}).Phaser
})
vi.mock("phaser",()=>new Proxy({__esModule:true},{
    get:(o,k)=>k==="default"?runtime:k in o?Reflect.get(o,k):Reflect.get(runtime,k),has:()=>true,
}))
await import("../../src/game/scenes/Game")
const {AdventureEconomyReplication}=await import("../../src/game/systems/Adventure/Multiplayer/AdventureEconomyReplication")
const {AdventureEconomy}=await import("../../src/game/systems/Adventure/Economy/AdventureEconomy")
const {AdventureLoot}=await import("../../src/game/systems/Adventure/Economy/AdventureLoot")
const {AdventureHealthPotion:Potion}=await import("../../src/game/systems/Adventure/Economy/AdventureHealthPotion")
const {confirmHealing}=await import("../../src/game/systems/Audio/CombatAudio")
const {ItemRegistry}=await import("../../src/game/systems/Items/ItemRegistry")
const {ExplorationAudio}=await import("../../src/game/systems/Audio/ExplorationAudio")
const {ExpeditionRuntime}=await import("../../src/game/systems/Adventure/Expedition/ExpeditionRuntime")
const {AdventureCombatEvents}=await import("../../src/game/systems/Adventure/Multiplayer/AdventureCombatEvents")
const {AdventurePersistence}=await import("../../src/game/systems/Adventure/Expedition/AdventurePersistence")
const {economy}=await import("../../src/game/systems/Adventure/Economy/AdventureEconomyBalance")
const {AdventureInteraction}=await import("../../src/game/systems/Adventure/AdventureInteraction")
const {AdventureExpedition}=await import("../../src/game/systems/Adventure/Expedition/AdventureExpedition")
const {fixture,settle}=await import("../support/audioFixture")
const {audioSettings}=await import("../../src/game/systems/Audio/AudioSettings")

// O Node do CI não tem `localStorage` global, e a persistência o resolve ao ser criada.
const stubStorage=()=>vi.stubGlobal("localStorage",{getItem:()=>null,setItem:vi.fn(),removeItem:vi.fn()})

// Carregar a cena com dependências gráficas simuladas, mantendo create, cleanup,
// reload, os callbacks de rede e o diretor de áudio reais.
class View {
    dispose(){}
    clear(){}
    sync(){}
}
for(const path of ["Dungeon/DungeonRig","Dungeon/DungeonLighting","Dungeon/DungeonFog","Dungeon/DungeonMinimap","AdventureInput"]){
    vi.doMock(`../../src/game/systems/Adventure/${path}`,()=>({[path.split("/").at(-1)!]:View}))
}
vi.doMock("../../src/game/ui/Adventure/AdventureInventoryHud",()=>({AdventureInventoryHud:View}))
vi.doMock("../../src/game/ui/Adventure/AdventureHud",()=>({AdventureHud:View}))
vi.doMock("../../src/game/systems/Audio/DungeonAudio",()=>({DungeonAudio:class {close(){} tick(){}}}))
vi.doMock("../../src/game/creature/character/PlayerTeam",()=>({PlayerTeam:class {activeTraits=[];getChildren(){return []}}}))
vi.doMock("../../src/game/creature/monsters/EnemyTeam",()=>({EnemyTeam:class {getChildren(){return []}}}))
vi.doMock("../../src/game/systems/Adventure/Dungeon/DungeonEncounters",()=>({encounters:()=>[]}))
vi.doMock("../../src/game/systems/Adventure/Multiplayer/AdventureEconomyReplication",()=>({
    AdventureEconomyReplication:class extends View {world={draw:vi.fn(),objects:new Map()}},
}))
vi.doMock("../../src/game/systems/Adventure/Party/AdventureParty",()=>({
    AdventureParty:class extends View {recruit={draw:vi.fn()};flushExperience(){}},
}))
vi.doMock("../../src/game/systems/Adventure/Multiplayer/AdventureReplication",()=>({
    AdventureReplication:class extends View {
        constructor(_session:unknown,_game:unknown,_party:unknown,_sight:unknown,_release:unknown,readonly ready:()=>void){super()}
        start(){}
        after(){}
    },
}))
vi.doMock("../../src/game/systems/Adventure/Expedition/ExpeditionRuntime",()=>({
    ExpeditionRuntime:class {
        constructor(game:unknown,config:unknown,_nav:unknown,_party:unknown,_economy:unknown,_session:unknown,_roster:unknown,reload:unknown){
            return Object.assign(Object.create(ExpeditionRuntime.prototype),{
                config,flow:new AdventureExpedition(),game,composition:()=>"a",reload,
                party:{humans:[],npc:new Map(),flushExperience:vi.fn(),snapshot:()=>({members:[]}),experience:{snapshot:vi.fn()}},
                roster:{snapshot:()=>({})},plan:{monster:"slime",attacks:[]},economy:{authority:{pendingReturns:()=>[]}},
                sync:vi.fn(),afterReveal:vi.fn(),dispose:vi.fn(),
            })
        }
    },
}))
const {AdventureScene}=await import("../../src/game/scenes/AdventureScene")
it.each(["voto","debug","restauração"])("cena após restart: uma descida somente por voto, após carregar (%s)",async mode=>{
    const config={floor:1,theme:"dark-dungeon",seed:42,size:"small"} as const
    const lobby={attempt:"old",config,actors:[],boss:{monster:"slime"}}
    const session={host:false,lobby,restart:()=>{lobby.attempt="new"}}
    stubStorage()
    const scene=new AdventureScene("maximus",config,session as never)
    const write=vi.spyOn(AdventurePersistence.prototype,"write").mockImplementation(()=>{})
    const {director,sources,scene:audio}=fixture()
    director.dispose()
    const post=runtime.Scenes.Events.POST_UPDATE
    const restart=vi.fn(()=>{
        audio.events.emit("shutdown")
        expect(audio.events.listenerCount(post)).toBe(0)
        scene.create()
    })
    const graphics=()=>({setDepth(){return this},setVisible:vi.fn(),destroy:vi.fn()})
    Object.assign(scene,{
        scene:{restart,pause:vi.fn(),resume:vi.fn()},events:audio.events,game:audio.game,sound:audio.sound,cameras:audio.cameras,
        lights:{setAmbientColor:vi.fn()},add:{graphics,group:vi.fn()},hero:{active:false},
        installPhysicsTiming:vi.fn(),installPhysicsProgress:vi.fn(),installPhysicsRate:vi.fn(),installTweenClockResync:vi.fn(),
        createLight:vi.fn(),createGraphicsQuality:vi.fn(),buildCover:vi.fn(),connectGraphicsQuality:vi.fn(),configurePhysics:vi.fn(),
        sample:vi.fn(),publish:vi.fn(),reveal:vi.fn(),drawMarkers:vi.fn(),updateMusic:vi.fn(),
    })
    const ready=()=>Reflect.get(scene,"replication").ready()
    const frame=()=>audio.events.emit(post)
    try{
        scene.create()
        ready()
        frame()
        await settle()
        expect(sources).toHaveLength(0)
        const previous=scene.audioDirector
        expect(previous?.mixer).toBeDefined()
        const expedition=Reflect.get(scene,"expedition")
        expedition.flow.resume("won",1)
        expedition.flow.call(["a"],0,"a")
        if(mode==="voto")expedition.vote("a",[expedition.flow.revision,"ready"])
        else if(mode==="debug")expedition.descend(2)
        else Reflect.get(scene,"reload")()
        await settle()
        expect(restart).toHaveBeenCalledOnce()
        expect(scene.floor).toBe(mode==="restauração"?1:2)
        expect(scene.audioDirector).not.toBe(previous)
        expect(scene.audioDirector?.mixer).toBeDefined()
        const play=vi.spyOn(scene.audioDirector!.exploration,"play")
        if(mode==="voto")expect(Reflect.get(scene,"arrival")).toEqual({floor:2,attempt:"new"})
        expect(audio.events.listenerCount(post)).toBeGreaterThan(0)
        frame()
        await settle()
        expect(sources).toHaveLength(0)
        expect(play).not.toHaveBeenCalled()
        ready()
        frame()
        expect(play).toHaveBeenCalledTimes(mode==="voto"?1:0)
        await settle()
        frame()
        await settle()
        expect(sources).toHaveLength(mode==="voto"?1:0)
        if(mode==="voto"){
            expect(sources[0].start).toHaveBeenCalledOnce()
            expect([...scene.audioDirector!.mixer!.voices][0].key).toBe("descend")
        }
    }finally{audio.events.emit("shutdown");write.mockRestore();vi.unstubAllGlobals()}
})

it.each(["voto","debug","erro"])("grava o checkpoint antes de confirmar a descida: %s",async mode=>{
    stubStorage()
    const write=vi.spyOn(AdventurePersistence.prototype,"write").mockImplementation(()=>{
        if(mode==="erro")throw Error("storage")
    })
    try{
        const runtime=Object.assign(Object.create(ExpeditionRuntime.prototype),{
            config:{floor:1,theme:"dark-dungeon",seed:42,size:"small"},flow:{phase:"won"},
            party:{humans:[],npc:new Map(),flushExperience:vi.fn(),snapshot:()=>({members:[]}),experience:{snapshot:vi.fn()}},
            roster:{snapshot:()=>({})},plan:{monster:"slime"},economy:{authority:{pendingReturns:()=>[]}},
            sync:vi.fn(),reload:vi.fn(),
        })
        runtime.descend(2,mode!=="debug")
        expect(write).toHaveBeenCalledOnce()
        expect(runtime.destination).toBe(mode==="voto"?2:undefined)
        await Promise.resolve()
        expect(runtime.reload).toHaveBeenCalledTimes(mode==="erro"?0:1)
    }finally{write.mockRestore();vi.unstubAllGlobals()}
})

it("mochila cheia recusa o componente e permite coletar o ouro",()=>{
    const loot=new AdventureLoot({theme:"dark-dungeon",floor:1,size:"small",seed:42},ItemRegistry)
    const a=new AdventureEconomy(loot,new Map(),["a"])
    const access={near:()=>true,position:{x:1,y:2},place:()=>({x:1,y:2})}
    a.players.get("a")!.inventory=Array.from({length:economy.capacity},(_,i)=>({id:String(i),key:"bow"}))
    a.market.ground.push({kind:"item",id:"d",item:{id:"x",key:"bow"},x:1,y:2},{kind:"gold",id:"g",amount:1,x:1,y:2})
    const before=a.revision,receipt={}
    a.run("a",1,{op:"use",id:"d"},access,receipt)
    expect(a.revision).toBe(before)
    expect(receipt).toEqual({})
    a.run("a",2,{op:"use",id:"g"},access,receipt)
    expect(receipt).toMatchObject({share:1})
    expect(a.market.ground.map(d=>d.id)).toEqual(["d"])
})

it("a ação de porta transporta o andar e descarta abertura regional antiga",()=>{
    const send=vi.fn(),openDoor=vi.fn()
    const relay=Object.assign(Object.create(AdventureCombatEvents.prototype),{
        game:{floor:2},session:{send},sequence:0,seen:{accept:()=>true},openDoor,
    })
    relay.door(3)
    const packet=send.mock.calls[0][1]
    expect(packet.floor).toBe(2)
    relay.receive({...packet,floor:1})
    relay.receive(packet)
    expect(openDoor).toHaveBeenCalledExactlyOnceWith(3)
})

it("só confirma descida após vitória e limpa a marca ao restaurar a conexão",()=>{
    const runtime=Object.assign(Object.create(ExpeditionRuntime.prototype),{
        flow:{revision:1,phase:"explore"},game:{},config:{floor:1},resolved:-1,economy:{local:{}},
        sound:{cancel:vi.fn(),restore:vi.fn()},plan:{monster:"slime"},
    })
    const packet={phase:"loading",transition:"descend",revision:2,floor:1}
    runtime.apply(packet)
    expect(runtime.destination).toBeUndefined()
    runtime.flow.phase="won"
    runtime.apply({...packet,floor:2})
    expect(runtime.destination).toBeUndefined()
    runtime.apply(packet)
    expect(runtime.destination).toBe(2)
    runtime.apply({...packet,full:true,transition:"restore"})
    expect(runtime.destination).toBeUndefined()
})

it("uma falha ao preparar o checkpoint mantém a escada disponível sem autorizar a passagem",()=>{
    const runtime=Object.assign(Object.create(ExpeditionRuntime.prototype),{
        config:{floor:1},flow:{phase:"won"},party:{flushExperience:()=>{throw Error("checkpoint")}},
        sync:vi.fn(),reload:vi.fn(),
    })
    runtime.descend(2,true)
    expect(runtime.warning).toContain("Falha ao salvar")
    expect(runtime.destination).toBeUndefined()
    expect(runtime.flow.phase).toBe("won")
    expect(runtime.reload).not.toHaveBeenCalled()
})

it("somente o voto concluído autoriza a assinatura da escada",()=>{
    const flow={phase:"won",revision:3,vote:{all:["a"]},check:vi.fn(),confirm:vi.fn(()=>true)}
    const runtime=Object.assign(Object.create(ExpeditionRuntime.prototype),{
        config:{floor:1},flow,game:{combatClock:{nowMs:0}},composition:vi.fn(),descend:vi.fn(),
    })
    runtime.vote("a",[2,"ready"])
    expect(runtime.descend).not.toHaveBeenCalled()
    runtime.vote("a",[3,"ready"])
    expect(runtime.descend).toHaveBeenCalledExactlyOnceWith(2,true)
})

it("a sincronização integral cancela uma queda ainda sem desenho",()=>{
    const {receive,keys,objects,exploration}=guest()
    receive(1,{full:true})
    const drop={id:"g",kind:"gold",x:1,y:2}
    objects.set("g",drop)
    receive(2,{market:{ground:[drop]},exploration:{drops:["g"]}})
    receive(2,{full:true,market:{ground:[drop]}})
    objects.get("g")!.onLoot!(true)
    exploration.tick(500)
    expect(keys()).toEqual([])
})

function guest(){
    const play=vi.fn(),metric=vi.fn()
    const exploration=new ExplorationAudio({play,sees:()=>true} as never,()=>0,metric)
    const local={encounter:{playerId:"a",phase:"playing"},controller:{clearInput:vi.fn()},
        unit:{active:true,x:1,y:2,stopMoving:vi.fn(),attributes:{damage:{reset:vi.fn()},power:{reset:vi.fn()}}}}
    const objects=new Map<string,{open?:boolean;treasure?:boolean;x:number;y:number;onPlacement?:()=>void;onLoot?:(visible:boolean)=>void}>()
    const replica=Object.assign(Object.create(AdventureEconomyReplication.prototype),{
        local,party:[local],world:{objects,sync:vi.fn()},config:{floor:1},clear:vi.fn(),counter:0,
        game:{audioDirector:{exploration}},formation:{apply:()=>true,ally:()=>local.unit,npc:new Map([[2,local]])},
    })
    function receive(revision:number,data:object={},id="host"){
        replica.receive(id,"economy-state",{floor:1,revision,seq:revision,stats:{},panel:"",wallet:{playerId:"a",gold:0,inventory:[]},
            market:{ground:[],opened:[]},...data})
    }
    return {receive,objects,replica,play,metric,exploration,keys:()=>play.mock.calls.map(([k])=>k)}
}

it("só o recibo incremental da autoridade confirma ouro, inclusive parcela inteira zero",()=>{
    const {receive,keys}=guest()
    receive(1,{full:true,share:2})
    receive(2,{share:1},"b")
    receive(2,{share:1})
    receive(2,{share:1})
    receive(1,{share:1})
    receive(3,{pooled:true,share:0})
    receive(4,{share:1,full:true})
    receive(5,{share:1,floor:2})
    receive(6,{wallet:{playerId:"a",gold:4}})
    expect(keys()).toEqual(["gold","gold"])
})
it("conta reaplicações iguais e superadas sem tocar nem regredir o estado",()=>{
    const {receive,keys,metric,replica}=guest()
    receive(1,{full:true})
    receive(2,{share:1})
    receive(2,{share:1})
    receive(3)
    receive(2,{share:1})
    receive(2,{share:1,full:true})
    receive(2,{share:1,floor:2})
    receive(2,{share:1},"outro")
    receive(2)
    expect(metric.mock.calls).toEqual([["explore_duplicate"],["explore_duplicate"]])
    expect(keys()).toEqual(["gold"])
    expect(replica.current.revision).toBe(3)
})
it("o autor valida a cópia da poção; os demais só recebem o paciente",()=>{
    const {receive,keys,replica}=guest()
    const actor={},other={},send=vi.fn()
    const host=Object.assign(Object.create(AdventureEconomyReplication.prototype),{
        party:[actor,other],send,authority:{takeFalls:()=>[]},world:{sync:vi.fn()},
    })
    const detail={actor:"b",patient:"npc:2",potion:"privada",seq:17}
    host.broadcast(actor,undefined,{exploration:detail})
    expect(send.mock.calls[0][3].exploration).toEqual(detail)
    const shared=send.mock.calls[1][3]
    expect(shared.exploration).toStrictEqual({patient:"npc:2"})
    receive(1,{full:true})
    receive(2,shared)
    receive(2,shared)
    replica.game.audioDirector.exploration.director.sees=()=>false
    receive(3,shared)
    expect(keys()).toEqual(["drinkPotion"])
})
it("o tesouro preserva a queda do item recolhido enquanto o baú decodifica",()=>{
    const {receive,keys,play,exploration,objects,replica}=guest()
    receive(1,{full:true})
    const ground=["bow",ItemRegistry.completed()[0],Potion.key,ItemRegistry.artifacts()[0]].map((key,i)=>({
        kind:"item",id:`d${i}`,item:{id:`i${i}`,key},x:1,y:2,
    }))
    objects.set("c",{x:0,y:1,open:true,treasure:true})
    for(const d of ground)objects.set(d.id,d)
    receive(2,{market:{ground,opened:["c"]},openedChest:true,exploration:{chest:"c",drops:ground.map(d=>d.id)}})
    expect(replica.current.exploration).toBeUndefined()
    expect(keys()).toEqual([])
    for(const o of objects.values()){o.onPlacement?.();o.onLoot?.(true)}
    exploration.tick(500)
    expect(keys()).toEqual(["chest"])
    objects.delete("d0")
    receive(3,{market:{ground:ground.slice(1),opened:["c"]},exploration:{taken:"d0",actor:"a",seq:3},
        wallet:{playerId:"a",gold:0,inventory:[ground[0].item]}})
    play.mock.calls[0][4].started()
    for(const time of [55,90,135])exploration.tick(time)
    expect(keys()).toEqual(["chest","treasureOpen","fallRare","fallRelic","fallCommon","fallFlask"])
    play.mock.calls[4][4].started()
    exploration.tick(600)
    expect(keys().slice(-1)).toEqual(["takeCommon"])
})

it.each(["normal","interface muda","antes do desenho"])("interação rápida com baú e ouro: %s",async mode=>{
    const {receive,objects,replica}=guest()
    const {director,scene}=fixture()
    const volume=audioSettings.read()
    const settings=vi.spyOn(audioSettings,"read").mockReturnValue({...volume,interface:mode==="interface muda"?0:1,combat:1})
    replica.game.audioDirector=director
    const mixer=director.mixer!
    const start=vi.spyOn(mixer,"start")
    const hero={x:2,y:2}, drop={...hero,kind:"gold",id:"g",amount:1}
    let opened=false
    const chest={...hero,open:false,treasure:true}
    const target={bounds:{...hero,width:10,height:10},label:"usar",id:1,available:()=>true,activate:()=>{
        if(!opened){
            opened=chest.open=true
            objects.set("c",chest)
            objects.set("g",drop)
            receive(2,{market:{ground:[drop],opened:["c"]},openedChest:true,exploration:{chest:"c",drops:["g"]}})
        }else{
            objects.delete("g")
            receive(3,{market:{ground:[],opened:["c"]},share:1,exploration:{taken:"g",actor:"a",seq:3}})
        }
    }}
    const interaction=new AdventureInteraction([target],[])
    const frame=async(now:number)=>{
        scene.combatClock.nowMs=now
        director.exploration.tick(now)
        await settle()
    }
    try{
        receive(1,{full:true})
        interaction.resolve(hero,undefined,hero)
        if(mode!=="antes do desenho")objects.get("g")!.onLoot!(true)
        interaction.resolve(hero,undefined,"key")
        expect(replica.current.revision).toBe(3)
        expect(replica.current.market.ground).toEqual([])
        objects.get("c")!.onPlacement!()
        for(const t of [0,55,115,160,500])await frame(t)
        expect([...mixer.voices].map(v=>v.key)).toEqual(mode==="interface muda"?
            ["treasureOpen","fallGold"]:["chest","treasureOpen","fallGold","gold"])
        expect(start).toHaveBeenCalledTimes(mode==="interface muda"?2:4)
    }finally{settings.mockRestore();director.dispose();vi.unstubAllGlobals()}
})
it("uma disputa tem uma abertura; prêmio de chefe só materializa uma vez",()=>{
    const loot=new AdventureLoot({theme:"dark-dungeon",floor:1,size:"small",seed:42},ItemRegistry)
    const a=new AdventureEconomy(loot,new Map([["c","chest"]]),["a","b"])
    const access={near:()=>true,position:{x:1,y:2},place:()=>({x:1,y:2})}
    for(const p of ["a","b"])a.run(p,1,{op:"use",id:"c"},access)
    expect(a.market.opened).toEqual(["c"])
    expect(a.takeFalls()).toEqual(a.market.ground.map(d=>d.id))
    a.prize(access.position)
    a.prize(access.position)
    expect(a.takeFalls()).toHaveLength(1)
    expect(a.takeFalls()).toEqual([])
})
it("preserva o paciente e só confirma consumo após remoção; recrutamento exige novo integrante",()=>{
    const patient={active:true,health:1,maxHealth:100,heal(n:number){confirmHealing(this as never);this.health+=n}}
    expect(Potion.consume(patient)).toBe("")
    expect(Potion.drinking.has(patient)).toBe(false)
    expect(Potion.consume({...patient,health:100})).toBeTruthy()
    expect(Potion.consume({...patient,active:false})).toBeTruthy()
    expect(Potion.consume()).toBeTruthy()
    const {receive,keys}=guest()
    const bag={playerId:"a",gold:0,inventory:[{id:"p",key:Potion.key}]}
    receive(1,{full:true,wallet:bag})
    const drink={patient:"npc:2",potion:"p",actor:"a"}
    receive(2,{wallet:bag,exploration:{...drink,seq:2}})
    receive(3,{exploration:{...drink,seq:3},formation:{members:[]}})
    receive(4,{formation:{members:[]},exploration:{recruit:2}})
    receive(5,{formation:{members:[{serial:2}]},exploration:{recruit:2}})
    receive(6,{formation:{members:[{serial:2}]},exploration:{recruit:2}})
    expect(keys()).toEqual(["drinkPotion","recruitAlly"])
})
