import {it,vi,expect} from "vitest"
import {iceArena} from "./iceArena"
import {AdventureCombatEvents} from "../../src/game/systems/Adventure/Multiplayer/AdventureCombatEvents"
import {AudioDirector} from "../../src/game/systems/Audio/AudioDirector"
import {activate,gearArea} from "../../src/game/systems/Audio/ArtifactAudio"
import {AdventureReplication} from "../../src/game/systems/Adventure/Multiplayer/AdventureReplication"
import {AdventureUrielEffects} from "../../src/game/systems/Adventure/Multiplayer/AdventureUrielEffects"
import {Sequence} from "../../src/game/systems/Adventure/Multiplayer/AdventurePrediction"
import {AudioMixer} from "../../src/game/systems/Audio/AudioMixer"
import {EventEmitter} from "node:events"
import {AdventureScene} from "../../src/game/scenes/AdventureScene"

it.each(["antes","depois","oculto","restauração","vencido","descarte","expirou"])("Hydra letal no quadro integral: %s",async order=>{
    const a=iceArena(), hero=a.hero("reno"),actor=a.enemy,actors=[hero,actor]
    Object.assign(a.scene,{children:{list:[]},game:{events:new EventEmitter()},sound:{},
        cameras:{main:{midPoint:hero,worldView:{width:800}}}})
    const host=new AdventureCombatEvents(a.scene,{host:true,send:vi.fn()},actors,new Map(),vi.fn(),()=>42)
    const listener={hero,sees:()=>true,focus:()=>hero}
    let director=a.scene.audioDirector=new AudioDirector(a.scene,listener)
    let age=order==="vencido"?500:0
    const session={host:false,hostAge:()=>age}
    const guest=new AdventureScene("reno",{},session)
    const replica=new AdventureCombatEvents(guest,session,actors,new Map(),vi.fn())
    try {
        gearArea(actor,"titanichydra",hero,hero,()=>{
            hero.health=0
            a.scene.events.emit("adventure-impact",hero,"normal",1)
            hero.active=false
        })
        const packet=host.finalImpact
        expect(packet).toMatchObject({victim:0,index:1,world:42})
        actor.visible=false
        vi.spyOn(host,"capture").mockReturnValue([])
        for(const unit of actors)unit.frame??={name:"idle"}
        const send=vi.fn()
        const authority=Object.assign(Object.create(AdventureReplication.prototype),{
            game:a.scene,session:{host:true,send,suspended:false},combat:host,party:[{unit:hero}],
            ready:true,actors,tick:41,base:2,elapsed:1000,extras:new Map(),labels:new Map(),
            economy:{},sight:{geo:{doors:[]},sees:()=>order!=="oculto",changes:[]},
            fire:{capture:vi.fn()},forest:{capture:vi.fn()},special:{capture:vi.fn()},
            solar:new AdventureUrielEffects(actors),
        })
        authority.after(16)
        expect(send).not.toHaveBeenCalled()
        authority.finish()
        const frame=JSON.parse(JSON.stringify(send.mock.calls[0][1]))
        expect(frame.seq).toBe(packet.world)
        actor.visible=true
        director.life.dispose()
        Object.assign(guest,{hero,party:[{unit:hero}],living:[hero],enemyTeam:a.scene.enemyTeam,
            events:new EventEmitter(),game:a.scene.game,cameras:a.scene.cameras,sound:{},view:undefined,
            encounter:{phase:"playing",finish(){this.phase="defeat"}},projectiles:{getChildren:()=>[]},
            sight:{update:vi.fn(),sees:()=>true},expedition:{defeat:vi.fn(),afterReveal:vi.fn()},
            formation:{flushExperience:vi.fn(),recruit:{draw:vi.fn()}},economy:{world:{draw:vi.fn()}},
            rig:{hide:vi.fn()},lighting:{sync:vi.fn()},minimap:{sync:vi.fn()},controls:{clear:vi.fn()},
            rangeRing:{setVisible:vi.fn()},combatClock:{frameDeltaMs:16},
            drawMarkers:vi.fn(),publish:vi.fn(),disposeRoundResources:vi.fn(),dungeonAudio:undefined,
            scene:{pause:()=>guest.events.emit("pause")}})
        director=guest.audioDirector=new AudioDirector(guest,{...listener,sees:()=>guest.encounter.phase==="playing"})
        let decode!:(buffer:object)=>void
        const pending=new Promise<object>(resolve=>{decode=resolve})
        const voices=new Set(),start=vi.fn(v=>{
            voices.add(v)
            v.stop=()=>voices.delete(v)
            return true
        })
        director.mixer={voices,start,stop:AudioMixer.prototype.stop,warnings:new Set(),ctx:{state:"running"},
            cache:{ready:()=>undefined,get:()=>pending}}
        const peer=Object.assign(Object.create(AdventureReplication.prototype),{
            game:guest,session,combat:replica,ready:true,party:[{unit:hero}],sight:{geo:{doors:[]}},
            transitions:new Sequence(),frames:new Sequence(),applyWorld:vi.fn(),
            observed:new Set(frame.actors.map(row=>actors[row[0]])),
            fire:{reset:vi.fn()},forest:{receive:vi.fn()},special:{resetSummonAudio:vi.fn()},
            solar:new AdventureUrielEffects(actors),
            labels:new Map(),defeat:live=>guest.finishRound(live),
        })
        guest.replication=peer
        if(order!=="depois") replica.receive(packet)
        peer.apply({...frame,bases:undefined,liveEnd:order!=="restauração"},false)
        replica.receive(packet)
        await Promise.resolve()
        expect(actor.visible).toBe(false)
        expect(guest.encounter.phase).toBe("defeat")
        expect(start).not.toHaveBeenCalled()
        if(order==="descarte")replica.dispose()
        if(order==="expirou")age=500
        decode({})
        await Promise.resolve()
        const count=Number(order==="antes" || order==="depois")
        const impacts=start.mock.calls.filter(([v])=>v.key==="titanichydra")
        expect(impacts).toHaveLength(count)
        if(count)expect(impacts[0][0].priority).toBe(1)
        replica.dispose()
        expect([...voices].some(v=>v.key==="titanichydra")).toBe(false)
    }finally{host.dispose();director.life.dispose()}
})

it("anfitrião sem mixer transmite; convidado confere alvo, quadro, prazo, visibilidade e sequência",()=>{
    const a=iceArena(),actor=a.hero("reno"),actors=[actor,a.enemy],send=vi.fn()
    Object.assign(a.scene,{children:{list:[]},game:{events:new EventEmitter()},sound:{}})
    const host=new AdventureCombatEvents(a.scene,{host:true,send},actors,new Map(),vi.fn(),()=>42)
    const original=a.scene.audioDirector
    const director=a.scene.audioDirector=new AudioDirector(a.scene,{hero:actor,sees:()=>true,focus:()=>actor})
    const replica=new AdventureCombatEvents(a.scene,{host:false,hostAge:t=>performance.now()-t},actors,new Map(),vi.fn())
    try{
        activate(actor,"ludenstempest",a.enemy)
        const packet=send.mock.calls[0][1]
        expect(packet).toMatchObject({index:0,victim:1,world:42,occurrence:expect.any(Number)})
        a.scene.audioDirector=original
        expect(JSON.stringify(packet)).not.toContain("ludenstempest")
        replica.revealAudio(41,new Set(actors))
        replica.receive(packet)
        expect(a.play).not.toHaveBeenCalled()
        replica.revealAudio(42,new Set(actors))
        replica.receive(packet)
        replica.receive({...packet,seq:2,victim:undefined})
        replica.receive({...packet,seq:3,point:{x:NaN,y:1}})
        replica.receive({...packet,seq:4,sentAt:performance.now()-999})
        replica.receive({...packet,seq:5,occurrence:0})
        expect(a.play.mock.calls[0][0]).toBe("ludenstempest")
        expect(a.play.mock.calls[0][4].victim).toBe(a.enemy)
        a.enemy.visible=false
        expect(a.play.mock.calls[0][4].valid()).toBe(false)
        replica.receive({...packet,seq:6})
        a.enemy.visible=true
        replica.resetAudio(42)
        replica.receive({...packet,seq:7})
        expect(a.play).toHaveBeenCalledOnce()
    }finally{host.dispose();replica.dispose();director.life.dispose()}
})
