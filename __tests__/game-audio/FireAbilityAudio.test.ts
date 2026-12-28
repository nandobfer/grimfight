import {it,expect,vi,afterEach} from "vitest"
import {EventEmitter} from "node:events"
const runtime=await vi.hoisted(async()=>{
    const {createPhaserRuntimeStub}=await import("../support/phaserRuntimeStub")
    const stub=createPhaserRuntimeStub()
    const utils={String:stub.Utils.String,Array:{Shuffle:<T>(a:T[])=>a}}
    return Object.assign(globalThis,{Phaser:new Proxy(stub,{get:(o,k)=>k==="Utils"?utils:Reflect.get(o,k)})}).Phaser
})
vi.mock("phaser",()=>new Proxy({__esModule:true},{
    get:(o,k)=>k==="default"?runtime:k in o?Reflect.get(o,k):Reflect.get(runtime,k),has:()=>true
}))
import {createCombatArena} from "../support/combatArena"
import {CharacterRegistry} from "../../src/game/creature/CharacterRegistry"
import {MonsterRegistry} from "../../src/game/creature/monsters/MonsterRegistry"
import {contact} from "../../src/game/systems/Audio/CombatAudioResolver"
import {EventBus} from "../../src/game/tools/EventBus"
import {Banguela} from "../../src/game/creature/classes/Banguela"
import {Fandral} from "../../src/game/creature/classes/Fandral"
import {Dot} from "../../src/game/objects/StatusEffect/Dot"
import {AdventureCombatEvents} from "../../src/game/systems/Adventure/Multiplayer/AdventureCombatEvents"
import type {AdventureSession} from "../../src/game/systems/Adventure/Multiplayer/AdventureSession"
import {wallContact} from "../../src/game/systems/Adventure/AdventureFlight"
import {DungeonLayout,tile} from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"
import {DungeonGeometry,openingMs} from "../../src/game/systems/Adventure/Dungeon/DungeonGeometry"
import {DungeonVisibility} from "../../src/game/systems/Adventure/Dungeon/DungeonVisibility"
import {AudioDirector} from "../../src/game/systems/Audio/AudioDirector"

afterEach(()=>{EventBus.emit("gamestate","idle");vi.restoreAllMocks()})
function arena(name:string){
    const world=createCombatArena(),{scene}=world
    const emit=vi.fn(),add=vi.fn(),end=vi.fn()
    Object.assign(scene,{events:new EventEmitter(),audioDirector:{emit,fire:{add,end},canHear:()=>true,play:vi.fn()},combatClock:{nowMs:10}})
    Object.assign(scene.tweens,{addCounter:scene.tweens.add})
    const enemy=world.addEnemy(MonsterRegistry.create("zombie",scene),45,0)
    enemy.health=100000
    const hero=world.addPlayer(CharacterRegistry.create(name,scene,name))
    hero.target=enemy
    return {...world,hero,enemy,add,end,emit,cues:()=>emit.mock.calls.map(([k])=>k)}
}
it.each(["alvo","parede","congelamento"])("Banguela: uma ignição, cancelamento por %s",reason=>{
    const {hero,cues,step}=arena("banguela")
    hero.castAbility()
    expect(cues()).toEqual(["orbIgnite"])
    if(reason==="alvo")hero.target=undefined
    Object.assign(hero,{control:{decide:vi.fn(),clearLine:()=>reason!=="parede"}})
    if(reason==="congelamento")hero.emit("frozen")
    step(1500)
    expect(cues()).toEqual(["orbIgnite"])
})
it("mantém vários orbes em espera silenciosa com alvo válido até a soltura e o contato",()=>{
    const {hero,enemy,cues,frame,resolveProjectiles}=arena("banguela")
    Object.assign(enemy,{control:{decide:vi.fn()}})
    const caster=hero as Banguela
    Object.assign(hero,{control:{decide:vi.fn(),clearLine:()=>true,wallContact:()=>undefined}})
    const delay=500
    vi.spyOn(Phaser.Math,"FloatBetween").mockReturnValue(delay)
    caster.castAbility()
    const count=caster.preparing.size
    expect(count).toBeGreaterThan(1)
    for(let i=0;i<4;i++){
        frame(delay/5)
        expect(caster.preparing.size).toBe(count)
        expect(cues()).toEqual(["orbIgnite"])
    }
    frame(delay/5)
    expect(caster.preparing.size).toBe(0)
    expect(cues()).toEqual(["orbIgnite",...Array(count).fill("orbLaunch")])
    resolveProjectiles()
    expect(cues().filter(k=>k==="orbHit")).toHaveLength(count)
})
it.each([-tile,0,2,tile*0.75])("porta fechada em voo: centro a %i px da face, áudio só no lado de entrada",offset=>{
    const {hero,enemy,scene}=arena("banguela")
    const map=new DungeonLayout(6,3,0)
    map.cells.fill(1)
    map.doors.push({id:1,gate:false,x:2*tile,y:0,width:tile,height:3*tile})
    const geo=new DungeonGeometry(map), sight=new DungeonVisibility(geo,false)
    geo.applyDoors([openingMs],vi.fn())
    hero.teleportTo(tile,tile)
    enemy.teleportTo(4*tile,tile)
    let listener: typeof hero | typeof enemy = hero
    Object.assign(scene,{game:{events:new EventEmitter()},sound:{},state:"fighting"})
    const director=scene.audioDirector=new AudioDirector(scene,{hero,focus:()=>listener,sees:p=>sight.sees(listener,p)})
    const send=vi.fn(),start=vi.fn(()=>true)
    const fx=vi.spyOn(scene,"onHitFx")
    scene.events.on("adventure-action",send)
    try{
        const shot=(hero as Banguela).orbShot().fire(enemy)
        expect(send).toHaveBeenCalledOnce()
        send.mockClear()
        geo.close(geo.doors[0])
        const face=geo.doors[0].bounds.x
        const body={prev:{x:face+offset-4,y:tile},position:{x:3*tile,y:tile},width:8,height:6}
        Object.assign(shot.body,body)
        const wall=wallContact(body,geo.walls)!
        expect(wall.impact.x).toBe(face+Math.max(0,offset))
        expect(sight.door(hero,geo.doors[0].bounds)).toBe(true)
        expect(sight.sees(hero,wall.impact)).toBe(false)
        Object.assign(director,{mixer:{ctx:{state:"running"},start,cache:{ready:()=>({})},stop:vi.fn()}})
        shot.onHitWall(wall)
        shot.onHitWall()
        expect(fx).toHaveBeenCalledWith("fire",wall.impact.x,wall.impact.y)
        expect(send).toHaveBeenCalledOnce()
        const [,event,point]=send.mock.calls[0]
        expect(event).toBe("orbHit")
        expect(point.x).toBeCloseTo(face-0.01,5)
        expect(start).toHaveBeenCalledOnce()
        expect(sight.sees(hero,point)).toBe(true)
        expect(sight.sees(enemy,point)).toBe(false)
        const replica=new AdventureCombatEvents(scene,{host:false} as AdventureSession,[hero],new Map(),vi.fn())
        replica.revealAudio(1,new Set([hero]))
        const packet={action:"action",event,index:0,point,world:1}
        const play=vi.spyOn(director,"play")
        listener=enemy
        replica.receive({...packet,seq:1})
        expect(play).not.toHaveBeenCalled()
        listener=hero
        replica.receive({...packet,seq:2})
        expect(play).toHaveBeenCalledWith("orbHit",point,hero,false,{victim:undefined,occurrence:undefined})
    }finally{director.life.dispose()}
})
it("restaurar um disparo em voo não repete a partida e preserva o contato",()=>{
    const {hero,cues,resolveProjectiles}=arena("banguela")
    ;(hero as Banguela).orbShot().resumeFlight(0,0,0)
    resolveProjectiles()
    expect(cues()).toEqual(["orbHit"])
})
it("orbe especial substitui o fogo genérico, ataque básico mantém Fireball",()=>{
    const {hero,enemy,cues,resolveProjectiles}=arena("banguela")
    hero.landAttack()
    resolveProjectiles()
    ;(hero as Banguela).orbShot().fire(enemy)
    resolveProjectiles()
    expect(cues()).toEqual(["fireball","fireHit","orbLaunch","orbHit"])
})
it("Melisandre: renovar o grupo mantém só um adicional por ataque",()=>{
    const {hero,enemy,cues,scene,addPlayer}=arena("melisandre")
    const ally=addPlayer(CharacterRegistry.create("maximus",scene,"ally"))
    hero.castAbility()
    hero.castAbility()
    ally.emit("afterAttack",enemy)
    expect(cues()).toEqual(["empowerCast","empowerCast","empowerHit"])
    for(const effect of [...ally.statusEffects])effect.expire()
    ally.emit("afterAttack",enemy)
    expect(cues().filter(k=>k==="empowerHit")).toHaveLength(1)
})
it("Ragnaros: a recarga protege a erupção e o cone confirma o contato",()=>{
    const {hero,enemy,cues}=arena("ragnaros")
    for(let i=0;i<2;i++)hero.takeDamage(1,enemy,"normal",false,true,"test")
    expect(cues().filter(k=>k==="lavaRetaliation")).toHaveLength(1)
    expect(cues()).toContain("lavaHit")
})
it("Fandral: vítimas na mesma ocorrência e queimadura silenciosa",()=>{
    const {hero,enemy,scene,addEnemy,emit,cues,tweens}=arena("fandral")
    addEnemy(MonsterRegistry.create("zombie",scene),44,0).health=100000
    for(const u of scene.enemyTeam.getChildren())Object.assign(u.body,{x:u.x,y:u.y,width:16,height:16})
    ;(hero as Fandral).resumeSlash({bounds:{minX:0,maxX:100,minY:-50,maxY:50},progress:0,impacted:false,multiplier:1,facing:hero.facing})
    const slash=tweens.find(t=>t.config.onComplete && t.config.onUpdate)!
    ;(slash.config.onComplete as ()=>void)()
    const hits=emit.mock.calls.filter(([k])=>k==="flameSlashHit")
    expect(hits).toHaveLength(2)
    expect(hits[0][5]).toBeGreaterThan(0)
    expect(hits[1][5]).toBe(hits[0][5])
    for(const effect of enemy.statusEffects)if(effect instanceof Dot)effect.tick()
    expect(cues()).not.toContain("fireHit")
})
it.each(["success","frozen","died","caster","blocked","idle","shutdown"])("Yue: encerra o fluxo em %s e só descarrega ao confirmar",reason=>{
    const {hero,enemy,scene,cues,tweens,add,end}=arena("yue")
    hero.castAbility()
    expect(add).toHaveBeenCalledOnce()
    const ray=tweens.find(t=>t.config.onUpdate && t.config.onComplete)!
    if(reason==="success")(ray.config.onComplete as ()=>void)()
    if(reason==="frozen")hero.emit("frozen")
    if(reason==="died")enemy.emit("died")
    if(reason==="caster")hero.emit("died")
    if(reason==="idle")scene.events.emit("gamestate","idle")
    if(reason==="blocked"){
        Object.assign(hero,{control:{local:()=>false}})
        ;(ray.config.onUpdate as ()=>void)()
    }
    if(reason==="shutdown")scene.events.emit("shutdown")
    expect(end).toHaveBeenCalledOnce()
    expect(cues()).toEqual(reason==="success"?["fireRayHit"]:[])
})
it.each([true,false])("Fandral: prepara uma vez, com salto=%s, e cancela antes do impacto",jump=>{
    const {hero,enemy,add,end,cues}=arena("fandral")
    vi.spyOn(hero,"isInAttackRange").mockReturnValue(!jump)
    Object.assign(hero,{control:{motion:{start:vi.fn()},destination:{x:0,y:0}}})
    hero.castAbility()
    if(jump)(hero as Fandral).arrive(enemy)
    expect(add).toHaveBeenCalledOnce()
    hero.emit("frozen")
    expect(end).toHaveBeenCalledOnce()
    expect(cues()).toEqual(jump?["flameSlashLeap"]:[])
})
it("a defesa precede a resposta especializada",()=>{
    const hit=(absorbed:number,healthDamage:number)=>contact("staff","metal",true,{type:"fire",absorbed,healthDamage},"fireRayHit")
    expect([hit(1,0),hit(1,1),hit(0,1)]).toEqual(["absorb","breach","fireRayHit"])
})
