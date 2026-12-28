import {it,expect,vi,afterEach} from "vitest"
import {EventEmitter} from "node:events"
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
    BossStrikeEffects:class {tick(){} clear(){} destroy(){} resolve=visualImpact},
}))
import {createCombatArena} from "../support/combatArena"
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
