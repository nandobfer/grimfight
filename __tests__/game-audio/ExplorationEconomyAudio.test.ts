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

it.each(["voto","debug","erro"])("grava o checkpoint antes de confirmar a descida: %s",async mode=>{
    const write=vi.spyOn(AdventurePersistence.prototype,"write").mockImplementation(()=>{
        if(mode==="erro")throw Error("storage")
    })
    try{
        const runtime=Object.assign(Object.create(ExpeditionRuntime.prototype),{
            config:{floor:1,theme:"dark-dungeon",seed:42,size:"small"},flow:{phase:"won"},
            party:{humans:[],flushExperience:vi.fn(),snapshot:()=>({members:[]}),experience:{snapshot:vi.fn()}},
            roster:{snapshot:()=>({})},plan:{monster:"slime"},economy:{authority:{pendingReturns:()=>[]}},
            sync:vi.fn(),reload:vi.fn(),
        })
        runtime.descend(2,mode!=="debug")
        expect(write).toHaveBeenCalledOnce()
        expect(runtime.destination).toBe(mode==="voto"?2:undefined)
        await Promise.resolve()
        expect(runtime.reload).toHaveBeenCalledTimes(mode==="erro"?0:1)
    }finally{write.mockRestore()}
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
    objects.get("g")!.onPlacement!()
    exploration.tick(500)
    expect(keys()).toEqual([])
})

function guest(){
    const play=vi.fn(),metric=vi.fn()
    const exploration=new ExplorationAudio({play,sees:()=>true} as never,()=>0,metric)
    const local={encounter:{playerId:"a",phase:"playing"},controller:{clearInput:vi.fn()},
        unit:{active:true,x:1,y:2,stopMoving:vi.fn(),attributes:{damage:{reset:vi.fn()},power:{reset:vi.fn()}}}}
    const objects=new Map<string,{open?:boolean;treasure?:boolean;x:number;y:number;onPlacement?:()=>void}>()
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
it("o tesouro aguarda a voz do baú; coleta imediata cancela a queda, preservando o raro",()=>{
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
    for(const o of objects.values())o.onPlacement?.()
    exploration.tick(500)
    expect(keys()).toEqual(["chest"])
    objects.delete("d0")
    receive(3,{market:{ground:ground.slice(1),opened:["c"]},exploration:{taken:"d0",actor:"a",seq:3},
        wallet:{playerId:"a",gold:0,inventory:[ground[0].item]}})
    play.mock.calls[0][4].started()
    for(const time of [55,195,280])exploration.tick(time)
    expect(keys()).toEqual(["chest","takeCommon","treasureOpen","fallRare","fallRelic","fallFlask"])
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
