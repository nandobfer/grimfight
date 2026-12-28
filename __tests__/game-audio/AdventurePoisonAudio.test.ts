import { it, expect, vi, afterEach } from "vitest"
const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis, { Phaser: createPhaserRuntimeStub() }).Phaser
})
vi.mock(
    "phaser",
    () =>
        new Proxy(
            { __esModule: true },
            {
                get: (o, k) => (k === "default" ? runtime : k in o ? Reflect.get(o, k) : Reflect.get(runtime, k)),
                has: () => true,
            },
        ),
)
import { createCombatArena } from "../support/combatArena"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { EventBus } from "../../src/game/tools/EventBus"
import { AdventureCombatEvents } from "../../src/game/systems/Adventure/Multiplayer/AdventureCombatEvents"
import { AdventurePoisonAudio } from "../../src/game/systems/Adventure/Multiplayer/AdventurePoisonAudio"
import { AdventureSession } from "../../src/game/systems/Adventure/Multiplayer/AdventureSession"
import { WebRtcTransport } from "../../src/game/systems/Adventure/Multiplayer/WebRtcTransport"
import { nalaVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"
import { follow } from "../../src/game/systems/Audio/PoisonAbilityAudio"
import {fixture,settle} from "../support/audioFixture"
import {audioSettings,defaults} from "../../src/game/systems/Audio/AudioSettings"
import {EventEmitter} from "node:events"

afterEach(()=>{ EventBus.emit("gamestate","idle") })

function arena() {
    const world = createCombatArena()
    const { scene } = world
    const emit = vi.fn(),
        play = vi.fn()
    Object.assign(scene, { audioDirector: { emit, play, canHear: () => true } })
    const enemy = world.addEnemy(MonsterRegistry.create("zombie", scene), 50, 20)
    enemy.health = 100000
    const hero = (name: string) => {
        const u = world.addPlayer(CharacterRegistry.create(name, scene, name))
        u.target = enemy
        return u
    }
    return { ...world, hero, enemy, emit, play, cues: () => emit.mock.calls.map(([k]) => k) }
}

it("só entrega contato compatível depois do quadro, com ator e vítima visíveis",()=>{
    const {hero,enemy,scene,play}=arena()
    const nala=hero("nala")
    nala.visible=enemy.visible=true
    const actors=[nala,enemy]
    const peer=new AdventureCombatEvents(scene,{host:false} as AdventureSession,actors,new Map(),vi.fn())
    const event={seq:1,index:0,world:3,point:{x:10,y:10},action:"action",event:"snakeBite",occurrence:15,victim:1}
    peer.revealAudio(2,new Set(actors))
    peer.receive(event)
    expect(play).not.toHaveBeenCalled()
    peer.revealAudio(3,new Set(actors))
    peer.receive(event)
    peer.receive({...event,seq:2,event:"catalysis"})
    peer.receive({...event,seq:3,victim:undefined})
    peer.receive({...event,seq:4,event:"snakeFlow"})
    peer.receive({...event,seq:5,occurrence:0})
    expect(play).toHaveBeenCalledExactlyOnceWith("snakeBite",event.point,nala,false,expect.objectContaining({victim:enemy,occurrence:15}))
    peer.revealAudio(4,new Set([nala]))
    peer.receive({...event,seq:6,world:4})
    expect(play.mock.calls[0][4].valid()).toBe(false)
    peer.resetAudio(4)
    peer.receive({...event,seq:7,world:4})
    expect(play).toHaveBeenCalledOnce()
    peer.dispose()
})

it("aceita o primeiro quadro posterior à perda, sem renovar prazo ou atravessar ressincronização",()=>{
    const {hero,scene,play}=arena()
    const m=hero("maricuri")
    m.visible=true
    const peer=new AdventureCombatEvents(scene,{host:false} as AdventureSession,[m],new Map(),vi.fn())
    const clock=vi.spyOn(performance,"now").mockReturnValue(0)
    const event={seq:1,index:0,world:40,point:{x:10,y:10},action:"action",event:"alchemyBurst",occurrence:15}
    try{
        peer.revealAudio(39,new Set([m]))
        peer.receive(event)
        expect(play).not.toHaveBeenCalled()
        peer.revealAudio(41,new Set([m]))
        expect(play).toHaveBeenCalledOnce()
        expect(play.mock.calls[0][4].valid()).toBe(true)
        peer.receive({...event,seq:2,occurrence:16})
        expect(play).toHaveBeenCalledTimes(2)
        clock.mockReturnValue(500)
        peer.revealAudio(42,new Set([m]))
        peer.receive({...event,seq:3,occurrence:17})
        peer.receive({...event,seq:4,world:43})
        peer.resetAudio(44)
        peer.revealAudio(45,new Set([m]))
        peer.receive({...event,seq:5,world:43})
        expect(play).toHaveBeenCalledTimes(2)
    }finally{peer.dispose();clock.mockRestore()}
})

it("retém a mordida até revelar o quadro sem serpente e receber contatos tardios",async()=>{
    const {hero,enemy,scene}=arena()
    const nala=hero("nala")
    nala.visible=enemy.visible=true
    const local=fixture()
    local.scene.isAdventureReplica=true
    const sprite={setFrame:vi.fn(),setRotation(){return this},setScale(){return this},setFlip(){return this},
        setOrigin(){return this},setDepth(){return this},setAlpha(){return this},destroy:vi.fn()}
    Object.assign(scene,{audioDirector:local.director,textures:{exists:()=>true,get:()=>({has:()=>true})},
        add:{sprite:()=>sprite},visualEmitter:undefined})
    const actors=[nala,enemy]
    const peer=new AdventureCombatEvents(scene,{host:false} as AdventureSession,actors,new Map(),vi.fn())
    const event={seq:1,index:0,world:1,point:{x:10,y:10},action:"action",event:"snakeBite",occurrence:15,victim:1}
    try{
        peer.apply([[1,nalaVisuals.head.textureKey,"head",10,10,0,1,1,false,false,0,0,0,1,undefined,[0,15]]])
        peer.revealAudio(1,new Set(actors))
        expect(local.director.poison.flying(15)).toBe(true)
        peer.receive(event)
        await settle()
        expect(local.sources).toHaveLength(1)
        local.sources[0].onended?.()
        peer.receive({...event,seq:2,world:2})
        peer.apply([])
        await settle()
        expect(local.director.poison.flying(15)).toBe(false)
        peer.revealAudio(2,new Set(actors))
        await settle()
        peer.receive({...event,seq:3,world:2})
        await settle()
        expect(local.sources).toHaveLength(1)
    }finally{peer.dispose();local.director.dispose();vi.unstubAllGlobals()}
})

it("armamento oculto não anuncia o fim; só a conexão que recebeu o início recebe o cancelamento",()=>{
    const {hero,scene}=arena()
    const m=hero("maricuri")
    m.visible=true
    const local=fixture()
    Object.assign(scene,{events:local.events,children:{list:[]}})
    const session=new AdventureSession(vi.fn())
    const net=session.net=new WebRtcTransport("room",true,{
        identity:vi.fn(),open:vi.fn(),receive:vi.fn(),lost:vi.fn(),error:vi.fn(),admit:vi.fn(),
    })
    const link=()=>({opened:true,send:vi.fn((_text:string,_fast:boolean)=>true)})
    const stable=link(),previous=link(),replacement=link(),late=link(),blocked=link()
    const links=new Map([["a",stable],["b",previous],["c",blocked]])
    Object.assign(net,{links})
    const host=new AdventureCombatEvents(scene,session,[m],new Map(),vi.fn())
    try{
        local.director.emit("flaskPrime",{x:-1,y:10},m,false,undefined,14)
        scene.events.emit("adventure-end-prime",m,14)
        expect(stable.send).not.toHaveBeenCalled()
        blocked.send.mockReturnValueOnce(false)
        local.director.emit("flaskPrime",{x:10,y:10},m,false,undefined,15)
        links.set("b",replacement)
        links.set("d",late)
        m.visible=false
        scene.events.emit("adventure-end-prime",m,15)
        scene.events.emit("adventure-end-prime",m,15)
        expect(stable.send.mock.calls.map(([text])=>JSON.parse(text).data)).toMatchObject([
            {event:"flaskPrime",occurrence:15},{action:"endPrime",occurrence:15},
        ])
        expect(previous.send).toHaveBeenCalledOnce()
        expect(blocked.send).toHaveBeenCalledOnce()
        expect(replacement.send).not.toHaveBeenCalled()
        expect(late.send).not.toHaveBeenCalled()
    }finally{host.dispose();local.director.dispose();vi.unstubAllGlobals()}
})

it("fim confiável do armamento cancela voz ativa, quadro pendente e decodificação na réplica",async()=>{
    const {hero,scene}=arena()
    const m=hero("maricuri")
    m.visible=true
    const local=fixture()
    local.scene.isAdventureReplica=true
    Object.assign(scene,{audioDirector:local.director,events:new EventEmitter(),children:{list:[]}})
    const send=vi.fn()
    let world=1
    const host=new AdventureCombatEvents(scene,{host:true,send} as unknown as AdventureSession,[m],new Map(),vi.fn(),()=>world)
    const peer=new AdventureCombatEvents(scene,{host:false} as AdventureSession,[m],new Map(),vi.fn())
    const begin=(id:number)=>scene.events.emit("adventure-action",m,"alchemyPrime",{x:10,y:10},false,undefined,id)
    send.mockImplementation((_:string,packet:unknown)=>peer.receive(packet))
    try{
        peer.revealAudio(1,new Set([m]))
        begin(15)
        await settle()
        expect(local.director.mixer!.voices.size).toBe(1)
        scene.events.emit("adventure-end-prime",m,15)
        expect(send.mock.calls[1][1]).toMatchObject({action:"endPrime",occurrence:15,index:0})
        expect(local.director.mixer!.voices.size).toBe(0)
        world=2
        begin(16)
        scene.events.emit("adventure-end-prime",m,16)
        peer.revealAudio(2,new Set([m]))
        await settle()
        expect(local.sources).toHaveLength(1)
        // Use the other family: the director prefetches the next alchemyPrime variant.
        const decoded=await local.context.decodeAudioData()
        let resume!:()=>void
        local.context.decodeAudioData.mockImplementationOnce(()=>new Promise(resolve=>{
            resume=()=>resolve(decoded)
        }))
        scene.events.emit("adventure-action",m,"flaskPrime",{x:10,y:10},false,undefined,17)
        await settle()
        expect(local.sources).toHaveLength(1)
        scene.events.emit("adventure-end-prime",m,17)
        resume()
        await settle()
        expect(local.sources).toHaveLength(1)
    }finally{peer.dispose();host.dispose();local.director.dispose();vi.unstubAllGlobals()}
})

it("reconcilia somente a cabeça, move sem reinício e retira após ocultação ou saída",()=>{
    const {hero,enemy,scene}=arena()
    const nala=hero("nala")
    nala.visible=true
    const adapter=new AdventurePoisonAudio(scene,[nala,enemy])
    const head={}
    const stop=follow(nala,"snakeFlow",{},nala,head)
    const ref=adapter.capture(head)!
    expect(ref).toEqual([0,expect.any(Number)])
    const release=vi.fn()
    const add=vi.fn(()=>release)
    Object.assign(scene.audioDirector!,{poison:{add}})
    adapter.stage(1,nalaVisuals.head.textureKey,10,10,ref)
    adapter.stage(2,nalaVisuals.body.textureKey,20,20,ref)
    adapter.stage(3,nalaVisuals.head.textureKey,30,30,[1,ref[1]])
    adapter.reveal(new Set([nala]))
    adapter.stage(1,nalaVisuals.head.textureKey,11,12,ref)
    adapter.reveal(new Set([nala]))
    expect(add).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({point:{x:11,y:12}}))
    adapter.reveal(new Set())
    expect(release).toHaveBeenCalledOnce()
    adapter.reveal(new Set([nala]))
    adapter.remove(1)
    expect(release).toHaveBeenCalledTimes(2)
    stop()
    expect(adapter.capture(head)).toBeUndefined()
})

it("anfitrião mudo transmite a vítima; réplica prioriza a ameaça e descarta o quadro vencido",async()=>{
    const {scene,hero,enemy}=arena()
    const nala=hero("nala")
    const actors=[nala,enemy]
    nala.visible=enemy.visible=true
    Object.assign(scene,{events:new EventEmitter(),children:{list:[]}})
    const send=vi.fn()
    const host=new AdventureCombatEvents(scene,{host:true,send} as unknown as AdventureSession,actors,new Map(),vi.fn())
    const local=fixture()
    const forward=(...args:unknown[])=>scene.events.emit("adventure-action",...args)
    local.events.on("adventure-action",forward)
    local.actor.visible=true
    const replica=new AdventureCombatEvents(scene,{host:false} as AdventureSession,[nala,local.actor],new Map(),vi.fn())
    scene.audioDirector=local.director
    const clock=vi.spyOn(performance,"now").mockReturnValue(200)
    try{
        audioSettings.update({muted:true},false)
        local.director.emit("snakeBite",enemy,nala,false,enemy,77)
        expect(send).toHaveBeenCalledExactlyOnceWith("combat",expect.objectContaining({victim:1,occurrence:77}))
        const packet=send.mock.calls[0][1]
        expect(local.director.mixer!.voices.size).toBe(0)
        audioSettings.update({muted:false},false)
        local.scene.isAdventureReplica=true
        replica.revealAudio(1,new Set([nala,local.actor]))
        replica.receive(packet)
        await settle()
        expect([...local.director.mixer!.voices]).toMatchObject([{key:"snakeBite",priority:1}])
        clock.mockReturnValue(1200)
        replica.receive({...packet,seq:2,occurrence:78})
        await settle()
        expect(local.sources).toHaveLength(1)
    }finally{
        local.events.off("adventure-action",forward)
        local.director.dispose()
        replica.dispose()
        host.dispose()
        audioSettings.update(defaults,false)
        clock.mockRestore()
        vi.unstubAllGlobals()
    }
})
