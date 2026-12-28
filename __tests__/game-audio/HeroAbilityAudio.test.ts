import { it, expect, vi, afterEach } from "vitest"
import { EventEmitter } from "node:events"
import { CombatClock } from "../../src/game/systems/CombatClock"
const runtime=await vi.hoisted(async()=>{
    const {createPhaserRuntimeStub}=await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis,{Phaser:createPhaserRuntimeStub()}).Phaser
})
vi.mock("phaser",()=>new Proxy({__esModule:true},{
    get:(o,k)=>k==="default"?runtime:k in o?Reflect.get(o,k):Reflect.get(runtime,k),has:()=>true,
}))
import { createCombatArena } from "../support/combatArena"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { EventBus } from "../../src/game/tools/EventBus"
import { Summon } from "../../src/game/systems/Summon"
import { Helyna } from "../../src/game/creature/classes/Helyna"
import { AdventureDisplacement } from "../../src/game/systems/Adventure/Heroes/AdventureDisplacement"
import { AdventureController } from "../../src/game/systems/Adventure/AdventureController"
import { fixture,settle } from "../support/audioFixture"
import { Lalatina } from "../../src/game/creature/classes/Lalatina"
import { Hot } from "../../src/game/objects/StatusEffect/Hot"
import { EDNO_AEGIS_DURATION_MS } from "../../src/game/creature/classes/EdnoAegis"
afterEach(()=>{EventBus.emit("gamestate","idle");vi.restoreAllMocks()})
function arena(){
    const world=createCombatArena()
    const {scene}=world
    const audio={emit:vi.fn(),cancelCue:vi.fn(),canHear:()=>true}
    Object.assign(scene,{audioDirector:audio})
    const enemy=world.addEnemy(MonsterRegistry.create("zombie",scene),50,20)
    enemy.health=1e6
    const hero=(name:string)=>{
        const u=world.addPlayer(CharacterRegistry.create(name,scene,name))
        u.target=enemy
        u.health=u.maxHealth/2
        return u
    }
    return {...world,hero,enemy,audio,keys:()=>audio.emit.mock.calls.map(c=>c[0])}
}
it("uma oração para três aliados feridos, sem eco de heal; Holybolt tem voo e contato",()=>{
    const {hero,audio,keys,resolveProjectiles}=arena()
    const m=hero("melo"),f=hero("frank"),d=hero("dracula")
    Object.assign(audio,{hero:d})
    m.castAbility()
    expect(keys()).toEqual(["prayer"])
    expect(audio.emit.mock.calls[0][4]).toBe(d)
    expect(f.health).toBeGreaterThan(f.maxHealth/2)
    m.landAttack()
    resolveProjectiles()
    expect(keys().slice(1)).toEqual(["holyFlight","holyTouch"])
})
it("separa drenagem, caçada e recompensa sem repetir cura",()=>{
    const {hero,keys,enemy}=arena()
    const f=hero("frank")
    for(let i=0;i<3;i++)f.landAttack()
    expect(keys().slice(-2)).toEqual(["lifeDraw","lifeBack"])
    const d=hero("dracula")
    d.castAbility()
    d.landAttack()
    expect(keys()).toContain("bloodHunt")
    expect(keys()).toContain("bloodClaw")
    d.update(0,0)
    enemy.emit("died")
    enemy.emit("died")
    expect(keys().filter(k=>k==="bloodPrize")).toHaveLength(1)
    expect(keys()).not.toContain("heal")
})
it("Arise depende da criação e mantém contato de Dark Slash",()=>{
    const {hero,keys}=arena()
    const z=hero("zairon")
    z.landAttack()
    vi.spyOn(Summon,"summon").mockReturnValueOnce(undefined)
    z.castAbility()
    expect(keys()).toEqual(["graveCut"])
    z.castAbility()
    expect(keys()).toEqual(["graveCut","graveRaise"])
})
it.each([false,true])("mede no mixer a renovação de Edno com voz residual: %s",async(leak)=>{
    const {hero,scene}=arena()
    const edno=hero("edno")
    const {director,events}=fixture()
    const metrics:string[]=[]
    events.on("audio-metric",k=>metrics.push(k))
    Object.assign(scene,{audioDirector:director,events:new EventEmitter(),combatClock:new CombatClock()})
    try{
        edno.castAbility()
        await settle()
        const layers=()=>[...director.mixer!.voices].filter(v=>v.key==="aegisHum")
        expect(layers()).toHaveLength(1)
        if(leak)vi.spyOn(layers()[0],"stop").mockImplementationOnce(()=>{})
        edno.castAbility()
        await settle()
        expect(layers()).toHaveLength(leak?2:1)
        expect(metrics.filter(k=>k==="ability_renewals")).toHaveLength(1)
        expect(metrics.filter(k=>k==="ability_overlap")).toHaveLength(leak?1:0)
    }finally{director.dispose();vi.unstubAllGlobals()}
})
it("substitui a barreira sem dissipação antecipada e expira uma única vez",()=>{
    const {hero,keys,audio,scene}=arena()
    Object.assign(scene,{events:new EventEmitter(),combatClock:new CombatClock()})
    scene.combatClock.advance(EDNO_AEGIS_DURATION_MS)
    const e=hero("edno")
    e.castAbility()
    e.castAbility()
    expect(audio.cancelCue).toHaveBeenCalledOnce()
    expect(keys()).not.toContain("aegisEnd")
    for(let i=0;i<2;i++)scene.events.emit("update",0,EDNO_AEGIS_DURATION_MS)
    expect(keys().filter(k=>k==="aegisEnd")).toHaveLength(1)
})
it("Regrowth coletivo e restauração silenciosa de urso",()=>{
    const {hero,keys,frame}=arena()
    const h=hero("helyna") as Helyna
    hero("frank")
    Object.assign(h,{getPlacement:()=>"back"})
    h.castAbility()
    expect(keys()).toEqual(["bloom"])
    Object.assign(h,{getPlacement:()=>"front"})
    h.castAbility()
    h.restoreForm({form:"bear",remaining:50,pending:false,rake:0,energy:0,rage:0})
    expect(keys()).toEqual(["bloom","bearForm"])
    h.frozen=true
    frame(51)
    expect(keys()).not.toContain("humanForm")
    h.frozen=false
    frame();frame()
    expect(keys().filter(k=>k==="humanForm")).toHaveLength(1)
})
it("o primeiro contato das duas correntes engata uma vez e o congelamento interrompe a tração",()=>{
    const {hero,keys,enemy,audio,overlaps}=arena()
    const s=hero("silvia")
    s.castAbility()
    const chains=overlaps.filter(o=>o.group===enemy)
    expect(chains).toHaveLength(2)
    for(const c of chains)c.callback(c.projectile,enemy)
    expect(keys()).toEqual(["chainsOut","chainsLock","chainsIn"])
    enemy.frozen=true
    expect(audio.cancelCue).toHaveBeenCalledTimes(2)
    expect(keys()).not.toContain("chainsTaunt")
})

it("troca o anúncio por postura uma vez e ignora refresh e keep",()=>{
    const {hero,keys,scene,frame}=arena()
    const l=hero("lalatina") as Lalatina
    Object.defineProperty(scene,"usesBoard",{value:false})
    for(const stance of ["front","middle","back"] as const){
        l.stance=stance
        l.onPlacementChange()
        l.onPlacementChange()
        frame()
        l.refreshStats()
    }
    expect(keys().filter(k=>k.endsWith("Aura"))).toEqual(["wardAura","smiteAura","guardianAura"])
})
it("distingue pulsos naturais e não anuncia cura sem vida recuperada",()=>{
    const {hero,keys}=arena()
    const h=hero("helyna")
    for(const abilityName of ["Rejuvenation","Regeneração Frenética"]){
        const effect=new Hot({user:h,target:h,abilityName,duration:900,tickRate:300,value:10,valueType:"perTick"})
        h.health=h.maxHealth/2
        effect.tick()
        h.health=h.maxHealth
        effect.tick()
    }
    expect(keys()).toEqual(["sprout","bearPulse"])
})
it.each(["enraizada","interrompida","completa"])("salto só no primeiro deslocamento: %s",scenario=>{
    const {hero,scene,keys,audio}=arena()
    Object.assign(scene,{events:new EventEmitter(),combatClock:new CombatClock(),combatProximity:{invalidate:vi.fn(),queryCircle:()=>[]}})
    const h=hero("helyna")
    const control=new AdventureController(h,{} as ConstructorParameters<typeof AdventureController>[1],[])
    Object.assign(h,{control,getPlacement:()=>"middle",rooted:scenario==="enraizada"})
    h.castAbility()
    expect(control.motion.step).toBeDefined()
    expect(keys()).toEqual(["catForm"])
    scene.combatClock.advance(scenario==="completa"?control.motion.step!.remaining:10)
    control.motion.tick()
    control.motion.tick()
    if(scenario!=="enraizada"){
        expect(keys()).toEqual(["catForm","catLeap"])
        const id=audio.emit.mock.calls[1][5]
        expect(id).toBeGreaterThan(0)
        if(scenario==="interrompida"){
            h.rooted=true
            control.motion.tick()
            expect(audio.cancelCue).toHaveBeenCalledWith(id)
        }else expect(audio.cancelCue).not.toHaveBeenCalled()
    }else expect(keys()).toEqual(["catForm"])
    expect(control.motion.step).toBeUndefined()
})
it("interrompe avanço da caçada antes da chegada sem golpe automático",()=>{
    const {hero,scene,keys,enemy,audio}=arena()
    Object.assign(scene,{events:new EventEmitter()})
    const d=hero("dracula")
    const motion=new AdventureDisplacement(d,[])
    Object.assign(d,{control:{motion,destination:enemy}})
    d.castAbility()
    d.frozen=true
    expect(keys()).toEqual(["bloodHunt","bloodDash"])
    expect(audio.cancelCue).toHaveBeenCalledWith(audio.emit.mock.calls[1][5])
    expect(motion.step).toBeUndefined()
})

it("escudo protege o grupo com um único voto",()=>{
    const {hero,keys}=arena()
    const l=hero("lalatina")
    Object.assign(l,{getConfirmedPlacement:()=>"front"})
    l.castAbility()
    expect(keys()).toEqual(["shieldCast","wardGift"])
})
