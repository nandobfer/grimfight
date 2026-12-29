import { it,expect,vi,afterEach } from "vitest"
import { EventEmitter } from "node:events"
const runtime=await vi.hoisted(async()=>{
    const {createPhaserRuntimeStub}=await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis,{Phaser:createPhaserRuntimeStub()}).Phaser
})
vi.mock("phaser",()=>new Proxy({__esModule:true},{get:(o,k)=>k==="default"?runtime:k in o?Reflect.get(o,k):Reflect.get(runtime,k),has:()=>true}))
import { createCombatArena } from "../support/combatArena"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { profiles } from "../../src/game/systems/Audio/CombatAudioProfiles"
import { physicalCoverage,physicalKeys } from "../../src/game/systems/Audio/PhysicalHeroAudioCatalog"
import { EventBus } from "../../src/game/tools/EventBus"
import { IagoWhirlwindFx } from "../../src/game/fx/IagoWhirlwindFx"
import { Arrow } from "../../src/game/objects/Projectile/Arrow"
import { AdventureDisplacement } from "../../src/game/systems/Adventure/Heroes/AdventureDisplacement"
import { DarkCleave } from "../../src/game/objects/Projectile/DarkCleave"
import { fixture,settle } from "../support/audioFixture"
import { AudioDirector } from "../../src/game/systems/Audio/AudioDirector"
import type { Barbarian } from "../../src/game/creature/classes/Barbarian"
import type { Chichi } from "../../src/game/creature/classes/Chichi"
import type { Rukia } from "../../src/game/creature/classes/Rukia"
import type { Vania } from "../../src/game/creature/classes/Vania"

afterEach(()=>{EventBus.emit("gamestate","idle");AudioDirector.current?.dispose();vi.unstubAllGlobals()})
function arena(name:string){
    const world=createCombatArena()
    const {scene}=world
    Object.assign(scene.playerTeam,{activeTraits:[]})
    Object.assign(scene,{events:new EventEmitter(),walls:{getChildren:()=>[]}})
    const hero=world.addPlayer(CharacterRegistry.create(name,scene,name))
    const enemy=world.addEnemy(MonsterRegistry.create("zombie",scene),50,20)
    enemy.health=100000
    hero.target=enemy
    const stop=Object.assign(vi.fn(),{live:()=>true}),follow=vi.fn((_key:string)=>stop)
    const cues:string[]=[],xs:number[]=[]
    Object.assign(scene,{audioDirector:{physical:{follow},emit:(key:string,p:{x:number})=>{cues.push(key);xs.push(p.x)}}})
    return {...world,hero,enemy,cues,xs,follow,stop}
}
it("cobre as sete técnicas sem trocar as armas da S02",()=>{
    expect(physicalCoverage).toHaveLength(7)
    expect(physicalCoverage.flatMap(h=>h.phases.flatMap(p=>p.cues)).sort()).toEqual([...physicalKeys].sort())
    for(const h of physicalCoverage)expect(profiles.get(h.hero)?.weapon).toBe(h.weapon)
})
it("Mordred parte e chega no mesmo instante e confirma só um golpe",()=>{
    const {hero,enemy,cues,xs}=arena("mordred")
    const start=hero.x
    hero.castAbility()
    expect(cues).toEqual(["shadowOut","shadowIn","shadowCut"])
    expect(xs).toEqual([start,hero.x,enemy.x])
    expect(hero.x).not.toBe(start)
    vi.spyOn(hero,"getFartestEnemy").mockReturnValue(undefined)
    hero.castAbility()
    expect(cues).toHaveLength(3)
})
it("Grok só anuncia a transição e libera a pulsação na recuperação",()=>{
    const {hero,cues,follow,stop}=arena("grok")
    const grok=hero as Barbarian
    for(const health of [hero.maxHealth,1,1,hero.maxHealth]){
        hero.health=health
        grok.scaleSpeedWithLife()
    }
    expect(cues).toEqual(["rageStart"])
    expect(follow).toHaveBeenCalledOnce()
    expect(stop).toHaveBeenCalledOnce()
})
function dash(){
    const world=arena("rukia")
    const {hero,scene,enemy}=world
    const motion=new AdventureDisplacement(hero,[])
    Object.assign(hero,{control:{clearLine:()=>true,local:()=>true,motion}})
    const clock={frameDeltaMs:0,nowMs:0}
    Object.assign(scene,{combatClock:clock,combatProximity:{queryCircle:()=>[],invalidate:vi.fn()}})
    enemy.setPosition(180,20)
    const fx=vi.spyOn(scene,"onHitFx")
    const start=()=>{
        motion.start(enemy,{x:enemy.x-42,y:enemy.y})
        return motion.step!.remaining
    }
    const advance=(dt:number)=>{
        clock.frameDeltaMs=dt
        clock.nowMs+=dt
        motion.tick()
    }
    return {...world,start,advance,fx}
}
it.each([false,true])("atravessa o instante do golpe de Rukia (congelamento: %s)",frozen=>{
    const {hero,enemy,start,advance,fx,cues,xs}=dash()
    const before=enemy.health
    const duration=start()
    advance(duration/2)
    expect(enemy.health).toBe(before)
    expect(fx).not.toHaveBeenCalled()
    if(frozen)hero.emit("frozen")
    advance(duration/2)
    advance(duration)
    if(frozen){
        expect(enemy.health).toBe(before)
        expect(fx).not.toHaveBeenCalled()
        expect(cues).toEqual(["frostChain"])
    }else{
        expect(enemy.health).toBeLessThan(before)
        expect(fx).toHaveBeenCalledWith("cold",enemy.x,enemy.y,enemy)
        expect(cues).toEqual(["frostChain","rukiaCut"])
        expect(xs[1]).toBe(enemy.x)
    }
})
it("separa cancelamento durante a decodificação de um contato tardio da investida anterior",async()=>{
    const {scene,hero,enemy,start}=dash()
    const {director}=fixture()
    scene.audioDirector=director
    hero.visible=enemy.visible=true
    const metric=vi.spyOn(director,"physicalMetric")
    const follow=vi.spyOn(director.physical,"follow")
    const emit=vi.spyOn(director,"emit")
    start()
    const old=follow.mock.results[0]
    if(old.type!=="return")throw Error("Investida não iniciou")
    director.physical.tick()
    hero.emit("frozen")
    await settle()
    expect([...director.mixer!.voices].some(v=>v.key==="frostRush")).toBe(false)
    expect(metric).not.toHaveBeenCalledWith("orphan")
    start()
    ;(hero as Rukia).arrive(enemy,old.value)
    expect(metric.mock.calls.filter(([key])=>key==="orphan")).toHaveLength(1)
    expect(emit.mock.calls.some(([key])=>key==="rukiaCut")).toBe(false)
})
it("pausa após dano confirmado de Clover descarta o áudio sem órfão",async()=>{
    const {scene,hero,enemy}=arena("clover")
    const {director,events}=fixture()
    scene.audioDirector=director
    const metric=vi.spyOn(director,"physicalMetric")
    const play=vi.spyOn(director,"play")
    const before=enemy.health
    enemy.setPosition(hero.x,hero.y)
    const wave=new DarkCleave(scene,hero,hero,0,1)
    expect(enemy.health).toBeLessThan(before)
    expect(play.mock.calls.some(([key])=>key==="cleaveCut")).toBe(true)
    events.emit("pause")
    await settle()
    expect(metric).not.toHaveBeenCalledWith("orphan")
    expect(director.mixer!.voices.size).toBe(0)
    wave.destroy()
})
it("retoma Rukia sem início histórico, retorna sem golpe e interrompe no congelamento",()=>{
    const {hero,enemy,cues,follow,stop}=arena("rukia")
    const motion=new AdventureDisplacement(hero,[])
    motion.start(enemy,enemy,1,enemy,false,true)
    motion.start(enemy,hero,0)
    expect(cues).toEqual([])
    expect(follow.mock.calls.map(call=>call[0])).toEqual(["frostRush","frostReturn"])
    hero.emit("frozen")
    expect(stop).toHaveBeenCalledTimes(2)
    expect(motion.step).toBeUndefined()
    motion.start(enemy,enemy)
    motion.stop()
    expect(cues).toEqual(["frostChain"])
})
it("restaura a onda e o tornado sem repetir vítimas nem assinaturas",()=>{
    const {hero,enemy,cues,scene,follow}=arena("clover")
    enemy.setPosition(hero.x,hero.y)
    const wave=new DarkCleave(scene,hero,hero,0,1,[enemy])
    const caster=CharacterRegistry.create("iago",scene,"iago")
    caster.team=hero.team
    caster.target=enemy
    new IagoWhirlwindFx(caster,0,10,caster.abilityName,{x:enemy.x,y:enemy.y,travelled:1,hit:[enemy]})
    expect(cues).toEqual([])
    expect(follow).toHaveBeenCalledTimes(2)
    wave.destroy()
    scene.events.emit("shutdown")
})
it("Clover e Iago confirmam na origem e liberam ao sair",()=>{
    for(const name of ["clover","iago"]){
        const {hero,enemy,cues,scene,stop}=arena(name)
        enemy.setPosition(hero.x,hero.y)
        if(name==="clover")hero.castAbility()
        else new IagoWhirlwindFx(hero,0,10,hero.abilityName)
        expect(cues).toEqual(name==="clover"?["cleaveCast","cleaveCut"]:["tempestCast","tempestCut"])
        if(name==="clover")hero.emit("died")
        else scene.events.emit("shutdown")
        expect(stop,name).toHaveBeenCalled()
    }
})
it("ancora a prata no impacto da parede da Aventura, junto ao clarão",()=>{
    const {scene,hero}=arena("vania")
    const bolt=new Arrow(scene,0,0,hero)
    ;(hero as Vania).makeSilverBolt(bolt)
    bolt.resumeFlight(0,0,0)
    Object.assign(hero,{control:{}})
    Object.assign(bolt.body,{prevFrame:{x:0,y:0}})
    const fx=vi.spyOn(scene,"onHitFx")
    const {director,events}=fixture()
    scene.audioDirector=director
    const publish=vi.fn()
    events.on("adventure-action",publish)
    const play=vi.spyOn(director,"play")
    const impact={x:75,y:28}
    bolt.onHitWall({position:{x:70,y:25},impact})
    expect(bolt.x).not.toBe(impact.x)
    expect(fx).toHaveBeenCalledWith(bolt.damageType,impact.x,impact.y)
    expect(publish).toHaveBeenCalledWith(hero,"silverWall",impact,false,undefined)
    expect(play).toHaveBeenCalledWith("silverWall",impact,hero,false,expect.anything())
    events.off("adventure-action",publish)
})
it("Vania retoma o voo sem soltura e só rompe na parede uma vez",()=>{
    const {scene,hero,cues,follow,stop}=arena("vania")
    const bolt=new Arrow(scene,0,0,hero)
    ;(hero as Vania).makeSilverBolt(bolt)
    bolt.resumeFlight(0,0,0)
    expect(cues).toEqual([])
    expect(follow).toHaveBeenCalledOnce()
    bolt.onHitWall()
    bolt.onHitWall()
    expect(cues).toEqual(["silverWall"])
    expect(stop).toHaveBeenCalled()
})
it("trocar o alvo em voo preserva o disparo de prata e o contato na vítima real",()=>{
    const {hero,scene,addEnemy,resolveProjectiles,cues,xs}=arena("vania")
    const other=addEnemy(MonsterRegistry.create("zombie",scene),130,20)
    const vania=hero as Vania
    Object.assign(vania,{anims:{currentAnim:{key:"vania-attacking1-right"}}})
    vania.attacksCount=2
    vania.landAttack()
    vania.target=other
    resolveProjectiles()
    expect(cues).toEqual(["silverShot","silverHit"])
    expect(xs[1]).toBe(other.x)
})
it.each(["front","middle","back"] as const)("Chichi · %s · a saída administrativa é silenciosa",placement=>{
    const {hero,cues,follow,stop}=arena("chichi")
    const caster=hero as Chichi
    vi.spyOn(caster,"getPlacement").mockReturnValue(placement)
    const clone=caster.invoke()!
    Object.assign(clone.team,{activeTraits:[]})
    expect(cues).toContain("kiSpawn")
    if(placement==="front")expect(cues).toContain("kiGuard")
    if(placement==="middle"){
        caster.prepareOrb()
        clone.emit("frozen")
        expect(stop).toHaveBeenCalled()
        expect(cues).not.toContain("kiLaunch")
    }
    if(placement==="back"){
        clone.createHealingBeam(hero)
        clone.createHealingBeam(hero)
        expect(follow).toHaveBeenCalledTimes(2)
        expect(stop).toHaveBeenCalledOnce()
    }
    caster.destroyClone(false)
    expect(cues).not.toContain("kiLeaves")
})
