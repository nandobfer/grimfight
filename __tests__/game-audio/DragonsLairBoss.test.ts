import {it,expect,vi,afterEach} from "vitest"
import {EventEmitter} from "node:events"
import {createHash} from "node:crypto"
import {sweepPcmSha256} from "../../src/game/systems/Audio/TailSweepSamples"
const runtime=await vi.hoisted(async()=>{
    const {createPhaserRuntimeStub}=await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis,{Phaser:createPhaserRuntimeStub()}).Phaser
})
vi.mock("phaser",()=>new Proxy({__esModule:true},{
    get:(o,k)=>k==="default"?runtime:k in o?Reflect.get(o,k):Reflect.get(runtime,k),has:()=>true,
}))
const visualImpact=vi.hoisted(()=>vi.fn())
vi.mock("../../src/game/systems/MonsterAttacks/StrikeEffects",()=>({
    drawStrike:vi.fn(),
    BossStrikeEffects:class {tick(){} clear(){} destroy(){} finish(){} resolve=visualImpact},
}))
import {createCombatArena} from "../support/combatArena"
import {createTowerAbilityArena} from "../support/towerAbilityArena"
import {ExpeditionRuntime,type ExpeditionView} from "../../src/game/systems/Adventure/Expedition/ExpeditionRuntime"
import {sounds} from "../../src/game/systems/Audio/AudioCatalog"
import {navigation} from "../../src/game/systems/Audio/NavigationAudio"
import {audioSettings} from "../../src/game/systems/Audio/AudioSettings"
import {budget} from "../../src/game/systems/Audio/AudioMixer"
import {Preloader} from "../../src/game/scenes/Preloader"
import {fixture,settle} from "../support/audioFixture"
import {AudioDirector} from "../../src/game/systems/Audio/AudioDirector"
import {CombatClock} from "../../src/game/systems/CombatClock"
import {MonsterRegistry} from "../../src/game/creature/monsters/MonsterRegistry"
import {CharacterRegistry} from "../../src/game/creature/CharacterRegistry"
import {DungeonAbility} from "../../src/game/creature/monsters/DungeonAbility"
import {legacyAttacks} from "../../src/game/systems/Adventure/Expedition/AdventureBossCatalog"
import {BOSS_SPECIES} from "../../src/game/systems/MonsterAttacks/MonsterAttackPatterns"
import {BossStrikeAudio} from "../../src/game/systems/Audio/BossStrikeAudio"
import {bossCatalog} from "../../src/game/systems/Adventure/Expedition/AdventureBossCatalog"
import {bossPlan} from "../../src/game/systems/Adventure/Expedition/AdventureBossPlan"
import {rage} from "../../src/game/systems/Audio/InfernoNecropolisAudio"
import type {Creature} from "../../src/game/creature/Creature"

afterEach(()=>{AudioDirector.current?.dispose();vi.restoreAllMocks();vi.unstubAllGlobals();visualImpact.mockReset()})

it.each(["elder_dragon"] as const)("Torre: rotação de %s sincroniza aviso, dano e FX e respeita interrupção e restauração",async name=>{
    const {scene,addEnemy,addPlayer}=createCombatArena()
    const boss=addEnemy(MonsterRegistry.create(name,scene),220,220)
    const hero=addPlayer(CharacterRegistry.create("frank",scene,"hero"),250,220)
    hero.health=100000
    boss.visible=hero.visible=true
    boss.target=hero
    const {director}=fixture()
    const clock=scene.combatClock=new CombatClock()
    vi.spyOn(performance,"now").mockImplementation(()=>clock.nowMs)
    const theme=BOSS_SPECIES[name].theme
    Object.defineProperty(scene,"appearance",{value:{theme}})
    scene.audioDirector=director
    const ability=new DungeonAbility(boss,{boss:name})
    const advance=(ms:number)=>{clock.advance(ms);ability.tick(ms)}
    const voices:{key:string;at:number;hp:number}[]=[]
    const mixer=director.mixer!,start=mixer.start.bind(mixer)
    vi.spyOn(mixer,"start").mockImplementation((...args)=>{
        const ok=start(...args)
        if(ok)voices.push({key:args[0].key,at:clock.nowMs,hp:hero.health})
        return ok
    })
    const fx:number[]=[]
    visualImpact.mockImplementation(()=>fx.push(clock.nowMs))
    const initial=hero.health
    expect(ability.canStart()).toBe(true)
    expect(ability.cast()).toBe(true)
    const strike=ability.runner.pendingStrike!
    const id=legacyAttacks(theme)[strike.kind]
    const warnings=()=>voices.filter(v=>v.key===`${id}-warning`)
    const bursts=()=>voices.filter(v=>v.key===`${id}-burst`)
    await settle()
    expect(warnings()).toEqual([{key:`${id}-warning`,at:clock.nowMs,hp:initial}])
    advance(strike.duration/2)
    expect(hero.health).toBe(initial)
    expect(fx).toEqual([])
    advance(strike.duration/2)
    await settle()
    expect(hero.health).toBeLessThan(initial)
    expect(fx).toEqual([strike.duration])
    expect(bursts().map(v=>v.at)).toEqual(fx)
    const ally=addPlayer(CharacterRegistry.create("frank",scene,"second"),hero.x,hero.y)
    ally.visible=true
    ally.health=initial
    const seen=[id]
    for(const expected of legacyAttacks(theme).slice(1)){
        expect(ability.canStart()).toBe(true)
        ability.cast()
        const next=ability.runner.pendingStrike!
        expect(legacyAttacks(theme)[next.kind]).toBe(expected)
        seen.push(expected)
        await settle()
        advance(next.duration*.75)
        await settle()
        const before=hero.health
        if(expected==="tail-sweep")hero.x=ally.x=2000
        advance(next.duration*.25)
        await settle()
        if(expected==="tail-sweep"){
            expect(hero.health).toBe(before)
            hero.x=ally.x=250
        }
        expect(voices.filter(v=>v.key===`${expected}-burst`).map(v=>v.at)).toEqual([fx.at(-1)])
        expect(voices.some(v=>v.key===`${expected}-warning` && v.at<clock.nowMs)).toBe(true)
        expect(voices.some(v=>v.key===`${expected}-build` && v.at<clock.nowMs)).toBe(true)
        if(expected==="elder-breath"){
            expect(ally.health).toBeLessThan(initial)
            boss.emit("frozen")
            expect([...mixer.voices].some(v=>v.key.startsWith(expected))).toBe(false)
        }
    }
    expect(seen).toEqual(legacyAttacks(theme))
    fx.splice(1)
    ability.reset()
    const hp=hero.health
    const cast=ability.pattern!.prepare()!
    ability.runner.start(cast)
    boss.emit("frozen")
    advance(cast.strike.duration)
    await settle()
    expect(hero.health).toBe(hp)
    expect(fx).toHaveLength(1)
    expect(bursts()).toHaveLength(1)
    const count=warnings().length
    ability.runner.start(cast,cast.strike.duration/2,true)
    await settle()
    expect(warnings()).toHaveLength(count)
    advance(cast.strike.duration/2)
    await settle()
    expect(hero.health).toBeLessThan(hp)
    expect(fx).toHaveLength(2)
    expect(bursts().map(v=>v.at)).toEqual(fx)
    ability.destroy()
})

it.each(bossCatalog.filter(e=>["dragons-lair"].includes(e.theme)))("$id: rotação mista, aceleração, retomada e interrupção",({id,attack})=>{
    const hero={x:2,y:0,active:true,visible:true,health:1}
    const stop=vi.fn()
    const audio={hero,audible:()=>true,sees:()=>true,canHear:()=>true,dungeonMetric:vi.fn(),
        play:vi.fn((_key,_point,_actor,_volley,options)=>{options.started?.();return {stop}})}
    const clock={speed:1,nowMs:0}
    const actor={...hero,name:"elder_dragon",scene:{audioDirector:audio,combatClock:clock}} as unknown as Creature
    const s={...attack,kind:0,origin:{x:0,y:0},angle:0,length:100,points:[hero,hero],remaining:attack.duration}
    const sound=new BossStrikeAudio()
    sound.update(actor,id,s,1)
    expect(audio.play.mock.calls[0][4]).toMatchObject({priority:1,victim:hero})
    clock.speed=3
    sound.update(actor,id,s,1)
    expect(audio.play.mock.calls.at(-1)![4].timing().duration).toBeCloseTo(s.remaining/3000)
    sound.resolve(actor,id,s,1);sound.resolve(actor,id,s,1)
    expect(audio.play.mock.calls.map(c=>c[0]).filter(k=>!k.endsWith("-build"))).toEqual([`${id}-warning`,`${id}-burst`,`${id}-tail`])
    sound.update(actor,id,s,2,true)
    const last=audio.play.mock.calls.at(-1)!
    expect(last[0]).toBe(`${id}-build`)
    sound.cancel()
    expect(last[4].valid()).toBe(false)
    expect(stop).toHaveBeenCalled()
    expect(audio.dungeonMetric).toHaveBeenCalledTimes(1)
})
it("confere referências de escuta e fúria da espécie",()=>{
    const config={size:"small",floor:1} as const
    const plan=(seed:number)=>bossPlan({...config,theme:"dragons-lair",seed})
    expect(plan(108).attacks).toEqual(expect.arrayContaining(["dragon-bite","tail-sweep","elder-breath"]))
    expect(plan(133).attacks).toEqual(expect.arrayContaining(["ember-rain","void-waves","death-touch"]))
    expect(rage("elder_dragon")).toBe("elderRage")
})

it.each(["elder-breath","tail-sweep"] as const)("%s: decodifica no preparo frio e inicia no quadro da resolução",async id=>{
    const {director,actor,scene,context}=fixture()
    Object.assign(actor,{scene,visible:true,health:1})
    Object.assign(scene,{audioDirector:director,appearance:{theme:"dragons-lair"}})
    const clock=scene.combatClock
    vi.spyOn(performance,"now").mockImplementation(()=>clock.nowMs)
    const key=`${id}-burst` as const
    const mixer=director.mixer!,file=sounds[key].files[0]
    const playing=()=>[...mixer.voices].filter(v=>v.key===key)
    let release!:()=>void
    const gate=new Promise<void>(resolve=>{release=resolve})
    context.decodeAudioData.mockImplementation(async()=>{await gate;return {length:100,numberOfChannels:2}})
    const sound=new BossStrikeAudio()
    const attack=bossCatalog.find(e=>e.id===id)!.attack
    const s={...attack,kind:0,origin:{x:5,y:3},points:[{x:10,y:3}],angle:0,length:80,remaining:attack.duration}
    expect(mixer.cache.ready(file)).toBeUndefined()
    sound.update(actor,id,s,1)
    await settle()
    expect(mixer.cache.status(file)).toBe("carregando")
    clock.nowMs=130
    release()
    await settle()
    expect(mixer.cache.ready(file)).toBeDefined()
    expect(playing()).toHaveLength(0)
    clock.nowMs=s.duration
    sound.resolve(actor,id,s,1)
    expect(playing().map(v=>v.file)).toEqual([file])
    sound.restore()
})

it.each([80,130])("Varredura: decodificação %i ms após o FX só serve à próxima ocorrência",async delay=>{
    const {director,actor,scene,context}=fixture()
    Object.assign(actor,{scene,visible:true,health:1})
    Object.assign(scene,{audioDirector:director,appearance:{theme:"dragons-lair"}})
    const clock=scene.combatClock
    vi.spyOn(performance,"now").mockImplementation(()=>clock.nowMs)
    const mixer=director.mixer!,sound=new BossStrikeAudio()
    const start=vi.spyOn(mixer,"start")
    const impacts=()=>start.mock.calls.map(([voice])=>voice).filter(v=>v.key==="tail-sweep-burst" || v.key==="tail-sweep-tail")
    let release!:()=>void
    const gate=new Promise<void>(resolve=>{release=resolve})
    context.decodeAudioData.mockImplementation(async()=>{await gate;return {length:100,numberOfChannels:2}})
    const id="tail-sweep",attack=bossCatalog.find(e=>e.id===id)!.attack
    const s={...attack,kind:0,origin:{x:5,y:3},points:[{x:10,y:3}],angle:0,length:80,remaining:attack.duration}
    director.warmWarnings([id])
    sound.update(actor,id,s,1)
    await settle()
    clock.nowMs=s.duration
    sound.resolve(actor,id,s,1)
    clock.nowMs+=delay
    release()
    await settle()
    expect(impacts()).toEqual([])
    sound.update(actor,id,s,2)
    await settle()
    clock.nowMs+=s.duration
    sound.resolve(actor,id,s,2)
    expect(impacts()[0]?.file).toBe(sounds["tail-sweep-burst"].files[0])
    sound.restore()
})

it("aquece impactos do encontro e usa a alternativa pronta sem repetir a última voz",async()=>{
    const {director,actor,scene}=fixture()
    Object.assign(actor,{scene,visible:true,health:1})
    Object.assign(scene,{audioDirector:director})
    const mixer=director.mixer!,sound=new BossStrikeAudio()
    const key="tail-sweep-burst",files=sounds[key].files
    director.warmWarnings(["tail-sweep"])
    await settle()
    expect(files.every(file=>mixer.cache.ready(file))).toBe(true)
    expect(mixer.cache.ready(sounds["elder-breath-burst"].files[0])).toBeUndefined()
    const ready=mixer.cache.ready.bind(mixer.cache)
    vi.spyOn(mixer.cache,"ready").mockImplementation(file=>file===files[0] ? undefined : ready(file))
    const start=vi.spyOn(mixer,"start")
    sound.playImpact(actor,"tail-sweep",actor)
    expect(start.mock.calls.find(([voice])=>voice.key===key)?.[0].file).toBe(files[1])
    start.mockClear()
    vi.mocked(mixer.cache.ready).mockImplementation(file=>file===files[1]?ready(file):undefined)
    sound.playImpact(actor,"tail-sweep",actor)
    await settle()
    expect(start.mock.calls.some(([voice])=>voice.key===key)).toBe(false)
    sound.restore()
})

it("Dark Dungeon inicia imediatamente sem solicitar a Varredura",()=>{
    const prepare=vi.spyOn(navigation,"prepareSweep").mockReturnValue(new Promise<void>(()=>{}))
    const start=vi.fn(),events=new EventEmitter()
    const loader=Object.assign(new Preloader("Adventure","dark-dungeon"),{events,load:new EventEmitter(),scene:{start}})
    try{
        loader.init()
        loader.create()
        expect(start).toHaveBeenCalledWith("Adventure")
        expect(prepare).not.toHaveBeenCalled()
    }finally{events.emit("shutdown")}
})

it.each(["ready","failure","shutdown","timeout","reactivate"] as const)("pré-carga fria até a primeira Varredura da seed 108: %s",async outcome=>{
    const {director,scene,context}=fixture()
    director.dispose()
    const settings=audioSettings.read()
    const reactivate=outcome==="reactivate"
    if(reactivate)audioSettings.update({combat:0},false)
    const createBuffer=vi.fn((numberOfChannels:number,length:number,sampleRate:number)=>{
        const channels=Array.from({length:numberOfChannels},()=>new Float32Array(length))
        return {numberOfChannels,length,sampleRate,getChannelData:(i:number)=>channels[i]}
    })
    Object.assign(context,{createBuffer})
    vi.stubGlobal("AudioContext",class {constructor(){return context}})
    const key="tail-sweep-burst",files=sounds[key].files
    const buffers=files.map(()=>new ArrayBuffer(2))
    vi.stubGlobal("fetch",vi.fn(async(url:string)=>{
        const index=files.findIndex(file=>url.includes(file))
        return {ok:true,arrayBuffer:async()=>buffers[index]??new ArrayBuffer(1)}
    }))
    let release!:()=>void
    const gate=new Promise<void>(resolve=>{release=resolve})
    context.decodeAudioData.mockImplementation(async(...args:unknown[])=>{
        const index=buffers.indexOf(args[0] as ArrayBuffer)
        if(index>=0){
            if(reactivate || index===1)await gate
            if(index!==1 || outcome==="failure")throw Error("decode")
        }
        return {length:100,numberOfChannels:2}
    })
    navigation.enable()
    expect(navigation.launch()).toBe(context)
    const start=vi.fn(),events=new EventEmitter()
    const loader=Object.assign(new Preloader("Adventure","dragons-lair"),{events,load:new EventEmitter(),scene:{start}})
    try{
        if(outcome==="timeout")vi.useFakeTimers({toFake:["setTimeout","clearTimeout"]})
        loader.init()
        loader.create()
        if(reactivate)expect(start).toHaveBeenCalledWith("Adventure")
        await settle()
        if(!reactivate)expect(start).not.toHaveBeenCalled()
        if(outcome==="shutdown")events.emit("shutdown")
        if(outcome==="timeout"){
            vi.runOnlyPendingTimers()
            expect(start).toHaveBeenCalledOnce()
        }
        if(!reactivate)release()
        await settle()
        expect(start).toHaveBeenCalledTimes(outcome==="shutdown"?0:1)
        expect(events.listenerCount("shutdown")).toBe(0)
        if(outcome!=="ready" && !reactivate)return
        const host=expedition(108,true)
        try{
            const audio=new AudioDirector(scene as unknown as Creature["scene"])
            host.arena.scene.audioDirector=audio
            const mixer=audio.mixer!
            if(reactivate){
                audio.warmWarnings(host.run.plan.attacks)
                expect(mixer.cache.status(files[1])).toBe("carregando")
                expect(mixer.voices.size).toBe(0)
            }
            await settle()
            if(!reactivate){
                context.decodeAudioData.mockResolvedValueOnce({length:budget.bytes/4,numberOfChannels:1})
                await mixer.cache.get("pressure.mp3")
                expect(mixer.cache.ready("pressure.mp3")).toBeUndefined()
                expect(mixer.cache.ready(files[1])).toBeDefined()
            }
            const {rotation,boss}=host.run.group
            const kind=host.run.plan.attacks.indexOf("tail-sweep")
            const attack=rotation.pattern[kind],origin={x:160,y:160}
            rotation.index=kind+1
            rotation.strike={...attack,kind,origin,angle:0,length:80,points:[origin],remaining:attack.duration}
            const starts:number[]=[],fx:number[]=[]
            vi.spyOn(performance,"now").mockImplementation(()=>host.clock.nowMs)
            const play=mixer.start.bind(mixer)
            vi.spyOn(mixer,"start").mockImplementation((...args)=>{
                const ok=play(...args)
                if(ok && args[0].key===key)starts.push(host.clock.nowMs)
                return ok
            })
            visualImpact.mockImplementation(()=>fx.push(host.clock.nowMs))
            host.run.afterReveal()
            const elapsed=reactivate?attack.duration/2:0
            if(reactivate){
                host.clock.advance(elapsed)
                boss.tick(elapsed,[])
                scene.events.emit("pause")
                expect(starts).toEqual([])
                audioSettings.update(settings,false)
                scene.events.emit("resume")
                host.run.afterReveal()
                expect(starts).toEqual([])
            }
            host.clock.advance(attack.duration-elapsed)
            boss.tick(attack.duration-elapsed,[])
            expect(fx).toEqual([attack.duration])
            expect(starts).toEqual(fx)
            if(reactivate){
                expect(mixer.cache.status(files[1])).toBe("carregando")
                const voice=vi.mocked(mixer.start).mock.calls.find(([v])=>v.key===key)!
                expect(voice[0].file).toBe(files[0])
                expect(voice[1]).toBe(createBuffer.mock.results[0].value)
                const buffer=voice[1]
                expect(buffer.sampleRate).toBe(44100)
                const pcm=Buffer.alloc(buffer.length*4)
                for(const channel of [0,1]){
                    buffer.getChannelData(channel).forEach((v,i)=>pcm.writeInt16LE(v*32768,i*4+channel*2))
                }
                expect(createHash("sha256").update(pcm).digest("hex")).toBe(sweepPcmSha256)
                host.clock.advance(80)
                release()
            }
            await settle()
            if(reactivate)expect(mixer.cache.status(files[1])).toBe("pronto")
            expect(starts).toEqual(fx)
        }finally{host.run.dispose()}
    }finally{
        events.emit("shutdown")
        if(outcome==="timeout")vi.useRealTimers()
        release()
        AudioDirector.current?.dispose()
        navigation.release()
        if(reactivate)audioSettings.update(settings,false)
    }
})

function expedition(seed:number,host:boolean){
    const arena=createTowerAbilityArena()
    const {scene,clock}=arena
    const hero=arena.spawn("drake","player",165,160)
    hero.visible=true
    const config={size:"small",floor:1,seed,theme:"dragons-lair"} as const
    Object.defineProperty(scene,"appearance",{value:config})
    Object.defineProperty(scene,"isAdventureReplica",{value:!host})
    Object.assign(scene,{events:new EventEmitter(),floor:1})
    const send=vi.fn()
    const play=vi.fn((_key:string,_point,_actor,_volley,opts)=>{
        opts.started?.()
        return {stop:vi.fn(),at:clock.nowMs}
    })
    const person={unit:hero,pilot:"maximus",encounter:{playerId:"guest"}}
    type Args=ConstructorParameters<typeof ExpeditionRuntime>
    const nav={geo:{doors:[],nearby:()=>[],interaction:{elements:[]},map:{room:()=>({x:5,y:5})}}} as unknown as Args[2]
    const plan=bossPlan(config)
    const run=new ExpeditionRuntime(scene,config,nav,{people:[person],humans:[person],warn:vi.fn()} as unknown as Args[3],
        {authority:host,local:person} as unknown as Args[4],
        {send,hostAge:()=>0,id:host?"host":"guest"} as unknown as Args[5],{} as Args[6],vi.fn(),plan)
    Object.assign(scene,{audioDirector:{hero,play,emit:vi.fn(),audible:()=>true,sees:()=>true,canHear:()=>true,dungeonMetric:vi.fn()}})
    run.ruler.setActive(true).setVisible(true)
    run.ruler.health=run.ruler.maxHealth
    run.apply({phase:"battle",revision:1,carrier:"king",floor:1,sequence:0,max:run.ruler.maxHealth})
    return {run,clock,play,send,arena}
}

it.each([108,133])("Aventura %i: tick do chefe e confirmação no convidado coincidem com o FX",seed=>{
    const host=expedition(seed,true),guest=expedition(seed,false)
    const {rotation,boss}=host.run.group
    const wire=()=>structuredClone(host.send.mock.calls.at(-1)![1]) as ExpeditionView
    try{
        for(const [kind,id] of host.run.plan.attacks.entries()){
            const attack=rotation.pattern[kind]
            const origin={x:160,y:160}
            rotation.index=kind+1
            rotation.strike={...attack,kind,origin,angle:0,length:80,points:[origin],remaining:attack.duration}
            host.run.sync()
            guest.run.apply(wire())
            for(const side of [host,guest]){
                side.play.mockClear()
                side.run.afterReveal()
                side.clock.advance(attack.duration*.75)
                side.run.afterReveal()
                expect(side.play.mock.calls.map(c=>c[0])).toEqual([`${id}-warning`,`${id}-build`])
                side.clock.advance(attack.duration*.25)
            }
            visualImpact.mockClear()
            const fxTimes:number[]=[]
            visualImpact.mockImplementation(()=>fxTimes.push((fxTimes.length?guest:host).clock.nowMs))
            boss.tick(attack.duration,[])
            const impact=wire()
            expect(impact.impact?.kind).toBe(kind)
            guest.run.apply(impact)
            guest.run.apply(impact)
            expect(visualImpact).toHaveBeenCalledTimes(2)
            for(const [index,side] of [host,guest].entries()){
                const burst=side.play.mock.calls.findIndex(c=>c[0]===`${id}-burst`)
                expect(burst).toBeGreaterThanOrEqual(0)
                expect(side.play.mock.calls.filter(c=>c[0]===`${id}-burst`)).toHaveLength(1)
                expect(side.play.mock.results[burst].value.at).toBe(fxTimes[index])
                expect(side.play.mock.results[0].value.at).toBeLessThan(fxTimes[index])
                expect(side.play.mock.invocationCallOrder[burst]).toBeLessThan(visualImpact.mock.invocationCallOrder[index])
                expect(visualImpact.mock.calls[index][1]).toBe(rotation.index)
            }
            if(id==="elder-breath"){
                host.run.ruler.emit("frozen")
                expect(host.send.mock.calls.at(-1)?.[0]).toBe("common-impact")
                guest.run.applyCommonImpact(wire())
                expect(guest.play.mock.calls.find(c=>c[0]==="elder-breath-burst")![4].valid()).toBe(false)
            }
            guest.run.apply({...impact,full:true})
            expect(guest.play.mock.calls.filter(c=>c[0]===`${id}-burst`)).toHaveLength(1)
        }
    }finally{host.run.dispose();guest.run.dispose()}
})

it("o congelamento transmitido interrompe só a descarga correspondente do Dragonete visível",()=>{
    const host=expedition(108,true),guest=expedition(108,false)
    const spawn=(side:typeof host)=>{
        const u=side.arena.spawn("drake","enemy",150,160)
        u.id="drake:1"
        u.visible=true
        return u
    }
    const actor=spawn(host),replica=spawn(guest)
    const relay=()=>{
        const [kind,data]=host.send.mock.calls.at(-1)!
        expect(kind).toBe("common-impact")
        guest.run.applyCommonImpact(structuredClone(data))
        return data
    }
    try{
        const strike={kind:0,dragonArt:"breath",shape:"strip",name:actor.abilityName,origin:{x:150,y:160},
            points:[{x:165,y:160}],length:15,radius:10,angle:0,remaining:0,duration:500,commonSequence:1}
        host.arena.scene.events.emit("common-impact",actor,strike)
        relay()
        guest.run.afterReveal()
        const burst=guest.play.mock.calls.findIndex(c=>c[0]==="drake-burst")
        const tail=guest.play.mock.calls.findIndex(c=>c[0]==="drake-tail")
        const valid=guest.play.mock.calls[burst][4].valid
        actor.rooted=true
        expect(valid()).toBe(true)
        actor.emit("frozen")
        const stop=relay()
        expect(replica.active && replica.visible && replica.health>0).toBe(true)
        expect(valid()).toBe(false)
        for(const i of [burst,tail])expect(guest.play.mock.results[i].value.stop).toHaveBeenCalledOnce()
        host.arena.scene.events.emit("common-impact",actor,{...strike,commonSequence:2})
        relay()
        guest.run.afterReveal()
        guest.run.applyCommonImpact(stop)
        const bursts=guest.play.mock.calls.filter(c=>c[0]==="drake-burst")
        expect(bursts).toHaveLength(2)
        expect(bursts[1][4].valid()).toBe(true)
        host.arena.scene.events.emit("common-impact",actor,{...strike,commonSequence:3})
        relay()
        actor.emit("frozen")
        relay()
        guest.run.afterReveal()
        expect(guest.play.mock.calls.filter(c=>c[0]==="drake-burst")).toHaveLength(2)
    }finally{host.run.dispose();guest.run.dispose()}
})

it.each(["died","destroy","frozen","gamestate","cancel"])("sopro: %s interrompe o preparo e a descarga, inclusive o decode tardio",async event=>{
    const {scene,addEnemy,addPlayer}=createCombatArena()
    const boss=addEnemy(MonsterRegistry.create("elder_dragon",scene),220,220)
    const hero=addPlayer(CharacterRegistry.create("frank",scene,"hero"),250,220)
    boss.visible=hero.visible=true
    boss.target=hero
    const {director}=fixture()
    scene.audioDirector=director
    scene.combatClock=new CombatClock()
    const ability=new DungeonAbility(boss,{boss:"elder_dragon"})
    const pattern=ability.pattern!
    pattern.prepare();pattern.take()
    const cast=pattern.prepare()!
    expect(legacyAttacks("dragons-lair")[cast.strike.kind]).toBe("elder-breath")
    const interrupt=()=>event==="cancel"?ability.runner.cancel():event==="gamestate"?scene.events.emit(event):boss.emit(event)
    const active=()=>[...director.mixer!.voices].filter(v=>v.key.startsWith("elder-breath"))
    Object.defineProperty(scene,"appearance",{value:{theme:"dragons-lair"}})
    Object.assign(scene,{events:new EventEmitter()})
    ability.runner.start(cast)
    interrupt()
    await settle()
    expect(active()).toEqual([])
    expect(visualImpact).not.toHaveBeenCalled()
    ability.runner.start(cast,cast.strike.duration/3,true)
    await settle()
    expect(active().map(v=>v.key)).toEqual(["elder-breath-build"])
    scene.combatClock.advance(cast.strike.duration)
    ability.tick(cast.strike.duration)
    await settle()
    expect(active().some(v=>v.key==="elder-breath-burst")).toBe(true)
    interrupt()
    expect(active()).toEqual([])
    ability.destroy()
})
