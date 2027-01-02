import {expect,it,vi} from "vitest"
import {EventEmitter} from "node:events"
import {battle} from "../support/godric"
import type {Remulo} from "../../src/game/creature/classes/Remulo"
import {AdventureCombatState} from "../../src/game/systems/Adventure/AdventureCombatState"
import {pendingCombat,resumeCombat} from "../../src/game/systems/Adventure/Expedition/AdventurePendingCombat"
import {validMemory} from "../../src/game/creature/classes/remulo/GeneticMemory"
import {CombatThreatRegistry} from "../../src/game/systems/CombatThreats/CombatThreatRegistry"
import {AdventureScene} from "../../src/game/scenes/AdventureScene"
import {Skeleton} from "../../src/game/creature/monsters/Skeleton"
import {SkeletonAssassin} from "../../src/game/creature/monsters/SkeletonAssassin"
import {AdventureDisplacement} from "../../src/game/systems/Adventure/Heroes/AdventureDisplacement"
import {Arrow} from "../../src/game/objects/Projectile/Arrow"
import type {Chichi} from "../../src/game/creature/classes/Chichi"
import type {AdventureCompanion} from "../../src/game/systems/Adventure/Party/AdventureCompanion"
import {auroraFrame,dualDuration} from "../../src/game/creature/classes/KiridoCombat"
import type {Creature} from "../../src/game/creature/Creature"
import {EDNO_AEGIS_DURATION_MS} from "../../src/game/creature/classes/EdnoAegis"
import {AdventurePersistence,AdventureRoster} from "../../src/game/systems/Adventure/Expedition/AdventurePersistence"
import {AdventureEconomy} from "../../src/game/systems/Adventure/Economy/AdventureEconomy"
import {AdventureLoot} from "../../src/game/systems/Adventure/Economy/AdventureLoot"
import {generate,world} from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"
import {economyLayout} from "../../src/game/systems/Adventure/Dungeon/DungeonEconomyLayout"
import {DungeonGeometry} from "../../src/game/systems/Adventure/Dungeon/DungeonGeometry"
import {DungeonVisibility} from "../../src/game/systems/Adventure/Dungeon/DungeonVisibility"
import {AdventureReplication,Participant} from "../../src/game/systems/Adventure/Multiplayer/AdventureReplication"
import {AdventureEncounter} from "../../src/game/systems/Adventure/AdventureEncounter"
import {version} from "../../src/game/systems/Adventure/Multiplayer/AdventureLobby"
import type {AdventureSession} from "../../src/game/systems/Adventure/Multiplayer/AdventureSession"

function setup(){
    const {add,u,scene,enemy,addEnemy,overlaps,tweens}=battle()
    const clock={nowMs:1}
    Object.assign(scene,{combatClock:clock,events:new EventEmitter()})
    Object.defineProperty(scene,"usesBoard",{value:false})
    const r=add("remulo") as Remulo
    r.adventureCombat=new AdventureCombatState(r,()=>{})
    return {u,r,scene,clock,enemy,addEnemy,overlaps,tweens,combat:r.adventureCombat}
}
it("retoma Shadow Strike no registro de ameaças e cancela a investida ao abrir Belzebu",()=>{
    const {scene,r,u,addEnemy,combat}=setup()
    const assassin=addEnemy(new SkeletonAssassin(scene),40,0)
    const motion=new AdventureDisplacement(assassin,[])
    Object.assign(assassin,{control:{motion,destination:{x:16,y:0},encounterGroup:"A",engaged:true}})
    assassin.target=u
    r.target=assassin
    combat.contact(assassin)
    const ids=new Map<Creature,string>([[assassin,"assassin"],[u,"godric"]])
    assassin.castAbility()
    const saved=pendingCombat(assassin,ids,1)
    expect(saved.step?.target).toBe("godric")
    motion.stop()
    resumeCombat(assassin,saved,new Map<string,Creature>([["assassin",assassin],["godric",u]]))
    expect(motion.step?.remaining).toBe(saved.step!.remaining)
    expect(r.castAbility()).toBe(true)
    expect(motion.step).toBeUndefined()
    expect(assassin.casting).toBe(false)
    expect(r.suctionState()).toHaveLength(1)
    r.emit("disengaged")
})
it("descarta os efeitos no quadro de morte e ignora os mesmos ids ao reviver",()=>{
    function peer(host:boolean){
        const {scene,r,u,enemy}=setup()
        Object.defineProperty(scene,"isAdventureReplica",{value:!host})
        Object.assign(scene,{children:{list:[]},camera:{id:1},perRoundFx:{getChildren:()=>[]},enemyTeam:{getChildren:()=>[]}})
        const sight={geo:{doors:[],applyDoors:vi.fn(),nearby:()=>[]},changes:[],explored:[],sees:()=>true} as never
        const party=[r,u].map((unit,i)=>{
            Object.assign(unit,{texture:{has:()=>true},frame:{name:"idle_down_0"},rotation:0,scale:1})
            const hero=i?"godric":"remulo"
            return new Participant(unit,hero,new AdventureEncounter("run",i?"guest":"host"),sight,hero)
        })
        const send=vi.fn()
        const session={host,id:host?"host":"guest",suspended:false,send,lobby:{find:()=>({slot:1})}} as unknown as AdventureSession
        const replication=new AdventureReplication(session,scene,party,sight,vi.fn(),vi.fn(),vi.fn(),vi.fn(),vi.fn(),{sync:vi.fn()} as never)
        return {r,u,session,send,replication,scene,enemy}
    }
    const host=peer(true),guest=peer(false)
    const packet={room:"r",attempt:"run",v:version}
    host.send.mockImplementation((kind,data,fast)=>{
        if(kind==="frame")guest.session.onPacket!("host",{...packet,kind,data},fast)
    })
    const count=()=>guest.scene.events.listenerCount("postupdate")
    const before=count()
    host.r.adventureCombat!.engage()
    host.r.prepareAssimilation(host.u)!()
    host.r.target=host.enemy
    Object.assign(host.enemy,{control:{encounterGroup:"A",engaged:true},team:host.scene.enemyTeam})
    expect(host.r.castAbility()).toBe(true)
    host.r.emit("suction",120,40)
    host.session.onPacket!("host",{...packet,kind:"sync"},false)
    expect(guest.r.suctionState()).toHaveLength(1)
    expect(guest.r.assimilationState()).toHaveLength(1)
    expect(guest.r.devouring).toBe(true)
    host.r.active=false
    host.r.health=0
    host.replication.after(1000)
    expect(guest.r.active).toBe(false)
    expect(guest.r.devouring).toBe(false)
    expect(guest.r.suctionState()).toEqual([])
    expect(guest.r.assimilationState()).toEqual([])
    expect(count()).toBe(before)
    host.r.active=true
    host.r.health=10
    host.replication.after(1000)
    expect(guest.r.active).toBe(true)
    expect(guest.r.suctionState()).toEqual([])
    expect(guest.r.assimilationState()).toEqual([])
    guest.replication.dispose()
    host.replication.dispose()
})
it.each(["maximus","edno"])("Legião recebe só o excedente da Égide, começando por %s",first=>{
    const {r,combat,enemy,clock,scene}=setup()
    Object.assign(scene,{audioDirector:undefined})
    combat.engage()
    r.target=enemy
    const order=[first,first==="maximus"?"edno":"maximus"]
    for(const name of order){
        r.memory.entries.push({id:name,name,visual:name,placement:"front",hp:0,ad:0,ap:0,roll:1,casts:0})
    }
    expect(r.castAbility()).toBe(true)
    for(const name of order){
        const dt=r.memory.wait
        clock.nowMs+=dt
        Object.assign(clock,{frameDeltaMs:dt})
        r.selfUpdate(dt)
        expect(r.memory.current?.name).toBe(name)
    }
    const ids=new Map<Creature,string>([[r,"remulo"]])
    const layers=()=>{
        const rows=pendingCombat(r,ids,clock.nowMs).replays!
        return {legion:rows.find(row=>row.id==="maximus")!.action.legion!,
            aegis:rows.find(row=>row.id==="edno")!.action.aegis!.shield}
    }
    const {legion,aegis}=layers()
    expect(legion.phase).toBe("guard")
    expect(legion.left).toBeGreaterThan(0)
    expect(aegis).toBeGreaterThan(0)
    r.takeDamage(Math.floor(aegis/2),enemy,"true")
    const after=layers()
    expect(after.aegis).toBeLessThan(aegis)
    expect(after.legion).toMatchObject({left:legion.left,count:legion.count,phase:"guard"})
    const excess=Math.ceil(legion.left/2)
    r.takeDamage(after.aegis+excess,enemy,"true")
    const last=layers()
    expect(last.aegis).toBe(0)
    expect(last.legion.left).toBeCloseTo(legion.left-excess)
    expect(last.legion.phase).toBe("guard")
    expect(r.shield).toBeCloseTo(last.legion.left)
    r.emit("disengaged")
})
it("Égide assimilada consome só seu saldo e preserva escudo aliado na expiração",()=>{
    const {r,combat,enemy,clock,scene}=setup()
    Object.assign(scene,{audioDirector:undefined})
    combat.engage()
    r.target=enemy
    r.memory.entries.push({id:"npc:1",name:"edno",visual:"edno",placement:"front",hp:0,ad:0,ap:0,roll:1,casts:0})
    r.gainShield(100)
    const ally=r.shield
    r.castAbility()
    Object.assign(clock,{frameDeltaMs:r.memory.wait})
    r.selfUpdate(r.memory.wait)
    const grant=r.shield-ally
    expect(grant).toBeGreaterThan(0)
    r.takeDamage(grant/2,enemy,"true")
    expect(r.shield).toBeGreaterThan(ally)
    expect(r.shield).toBeLessThan(ally+grant)
    const saved=pendingCombat(r,new Map<Creature,string>([[r,"remulo"]]),clock.nowMs)
    expect(saved.replays?.[0].action.aegis?.shield).toBeCloseTo(r.shield-ally)
    Object.assign(clock,{frameDeltaMs:EDNO_AEGIS_DURATION_MS})
    scene.events.emit("update",clock.nowMs,EDNO_AEGIS_DURATION_MS)
    expect(r.shield).toBeCloseTo(ally)
    const b=setup()
    Object.assign(b.scene,{audioDirector:undefined})
    b.r.restoreMemory(saved.memory!)
    b.r.shield=ally+saved.replays![0].action.aegis!.shield
    resumeCombat(b.r,saved,new Map<string,Creature>([["remulo",b.r]]))
    Object.assign(b.clock,{frameDeltaMs:EDNO_AEGIS_DURATION_MS})
    b.scene.events.emit("update",b.clock.nowMs,EDNO_AEGIS_DURATION_MS)
    expect(b.r.shield).toBeCloseTo(ally)
    b.r.emit("disengaged")
    r.emit("disengaged")
})
it("não reinicia uma sucção repetida na réplica e não abre interceptação local",()=>{
    const host=setup(),guest=setup()
    Object.defineProperty(guest.scene,"isAdventureReplica",{value:true})
    host.r.emit("suction",120,40)
    host.clock.nowMs+=50
    const rows=host.r.suctionState()
    guest.r.replicaVortex(true)
    guest.r.replicaSuction(rows)
    guest.clock.nowMs+=10
    guest.r.replicaSuction(rows)
    expect(guest.r.suctionState()).toEqual([{...rows[0],elapsed:60}])
    expect(CombatThreatRegistry.of(guest.scene).remaining(guest.r)).toBe(0)
    guest.r.replicaVortex(false)
    guest.clock.nowMs+=rows[0].duration
    guest.scene.events.emit("postupdate")
    expect(guest.r.suctionState()).toEqual([])
})
it("retoma vida máxima, rolagem, cursor, intervalo e vórtice sem sortear novamente",()=>{
    const {u,r,combat,clock}=setup()
    expect(r.prepareAssimilation(u)).toBeUndefined()
    combat.deadline=500
    u.adventureSeat="godric"
    u.id="first:player"
    vi.spyOn(r,"rollDestiny").mockReturnValue(16)
    r.prepareAssimilation(u)!()
    r.castAbility()
    r.memory.advance(r.memory.wait,false)
    clock.nowMs+=200
    const save=JSON.parse(JSON.stringify(pendingCombat(r,new Map([[r,r.id]]),clock.nowMs))).memory
    expect(validMemory(save)).toBe(true)
    const next=setup()
    const roll=vi.spyOn(next.r,"rollDestiny")
    next.r.restoreMemory(save)
    expect(next.r.assimilationState()).toEqual(r.assimilationState())
    const guest=setup()
    Object.defineProperty(guest.scene,"isAdventureReplica",{value:true})
    guest.r.replicaAssimilation(r.assimilationState())
    guest.clock.nowMs+=20
    guest.r.replicaAssimilation(r.assimilationState())
    expect(guest.r.assimilationState()).toEqual([{...save.essences[0],elapsed:220}])
    expect(guest.r.memory.entries).toEqual([])
    guest.r.emit("disengaged")
    next.u.adventureSeat="godric"
    next.u.id="second:player"
    next.combat.deadline=500
    next.r.prepareAssimilation(next.u)!()
    expect(next.r.maxHealth).toBe(r.maxHealth)
    expect(next.r.captureMemory()).toEqual(save)
    expect(roll).not.toHaveBeenCalled()
    next.combat.deadline=next.clock.nowMs
    next.combat.advance()
    expect(next.r.memory.entries).toEqual([])
    expect(next.r.devouring).toBe(false)
})
it("mantém outro encontro independente e não permite conjuração da réplica",()=>{
    const {r,scene,enemy,combat}=setup()
    combat.deadline=1000
    Object.assign(enemy,{control:{engaged:true,encounterGroup:"outro"}})
    Object.assign(r,{control:{local:()=>false}})
    r.castAbility()
    expect(CombatThreatRegistry.of(scene).intercept(enemy,enemy)).toBe(false)
    r.target=enemy
    expect(CombatThreatRegistry.of(scene).intercept(enemy,enemy)).toBe(false)
    Object.defineProperty(scene,"isAdventureReplica",{value:true})
    expect(r.castAbility()).toBe(false)
    r.emit("disengaged")
})
it.each(["B","BA","AB"])("sem mira, usa o contato de Remulo independentemente da ordem dos disparos (%s)",order=>{
    const {r,u,scene,combat,enemy:a,addEnemy}=setup()
    const b=addEnemy(new Skeleton(scene),10,0)
    Object.assign(a,{control:{encounterGroup:"A",engaged:true}})
    Object.assign(b,{control:{encounterGroup:"B",engaged:true},target:u})
    Object.assign(r,{control:{local:()=>true}})
    combat.contact(a)
    r.target=undefined
    const registry=CombatThreatRegistry.of(scene)
    const cancelA=vi.fn(),cancelB=vi.fn()
    for(const group of order){
        if(group==="A")registry.track(a,a,cancelA)
        else registry.track(b,b,cancelB)
    }
    expect(r.castAbility()).toBe(true)
    expect(registry.group(r)).toBe("A")
    expect(cancelA).toHaveBeenCalledTimes(order.includes("A")?1:0)
    expect(cancelB).not.toHaveBeenCalled()
    expect(registry.intercept(a,a)).toBe(true)
    expect(registry.intercept(b,b)).toBe(false)
})
it.each([false,true])("reavalia o grupo derrotado antes do desengajamento, ameaça pendente de A: %s",pending=>{
    const {r,scene,combat,enemy:a,addEnemy}=setup()
    const b=addEnemy(new Skeleton(scene),20,0)
    Object.assign(a,{control:{encounterGroup:"A",engaged:true}})
    Object.assign(b,{control:{encounterGroup:"B",engaged:true},target:r})
    Object.assign(r,{control:{local:()=>true}})
    const registry=CombatThreatRegistry.of(scene)
    const cancelA=vi.fn(),cancelB=vi.fn()
    combat.contact(a)
    if(pending)registry.track(a,a,cancelA)
    a.active=false
    a.health=0
    r.target=undefined
    registry.track(b,b,cancelB)
    expect(combat.contactGroup).toBe("A")
    expect(r.castAbility()).toBe(true)
    expect(registry.group(r)).toBe(pending?"A":"B")
    expect(cancelB).toHaveBeenCalledTimes(pending?0:1)
    expect(cancelA).toHaveBeenCalledTimes(pending?1:0)
    expect(registry.intercept(b,b)).toBe(!pending)
})
it.each([true,false])("Belzebu distingue a flecha cravada da ameaça em voo (parede: %s)",wall=>{
    const {r,scene,combat,enemy:a,addEnemy,overlaps,tweens}=setup()
    const b=addEnemy(new Skeleton(scene),20,0)
    const point={x:24,y:0}
    const wallContact=vi.fn(()=>({position:point,impact:point}))
    Object.assign(scene,{audioDirector:undefined,walls:{},perRoundFx:{add:vi.fn()}})
    Object.assign(a,{control:{encounterGroup:"A",engaged:true,wallContact},target:r})
    Object.assign(b,{control:{encounterGroup:"B",engaged:true},target:r})
    Object.assign(r,{control:{local:()=>true}})
    combat.contact(a)
    const first=new Arrow(scene,a.x,a.y,a).fire(r)
    const destroyed=vi.fn()
    first.once("destroy",destroyed)
    if(wall){
        Object.assign(first.body,{prevFrame:{x:a.x,y:a.y}})
        Object.assign(first,{anims:{stop:vi.fn()}})
        const collision=overlaps.find(o=>o.projectile===first&&o.group===scene.walls)!
        collision.callback(first,{body:{}})
        expect(wallContact).toHaveBeenCalled()
        expect(collision.destroyed).toBe(true)
        expect(first.body.enable).toBe(false)
    }
    a.health=0
    a.active=false
    r.target=undefined
    const second=new Arrow(scene,b.x,b.y,b).fire(r)
    expect(r.castAbility()).toBe(true)
    expect(r.captureMemory().vortexGroup).toBe(wall?"B":"A")
    expect(second.active).toBe(!wall)
    expect(destroyed).toHaveBeenCalledTimes(wall?0:1)
    if(wall)expect(tweens.find(t=>t.config.targets===first&&t.config.alpha===0)?.stopped).toBe(false)
    first.destroy()
    second.destroy()
    r.emit("disengaged")
})
it("retoma o grupo do mestre antes de abrir Belzebu e descarta o vínculo ao desengajar",()=>{
    const a=setup()
    Object.assign(a.enemy,{control:{encounterGroup:"A",engaged:true}})
    const guard=a.addEnemy(new Skeleton(a.scene),15,0)
    guard.master=a.enemy
    a.combat.contact(guard)
    const b=setup()
    b.combat.resume(JSON.parse(JSON.stringify(a.combat.snapshot(a.clock.nowMs))),b.clock.nowMs)
    const survivor=b.addEnemy(new Skeleton(b.scene),120,0)
    Object.assign(survivor,{control:{encounterGroup:"A",engaged:true}})
    Object.assign(b.enemy,{control:{encounterGroup:"B",engaged:true}})
    Object.assign(b.r,{control:{local:()=>true}})
    b.r.target=undefined
    expect(b.r.castAbility()).toBe(true)
    expect(b.r.captureMemory().vortexGroup).toBe("A")
    b.clock.nowMs=b.combat.deadline
    b.combat.advance()
    b.combat.engage()
    expect(b.r.castAbility()).toBe(true)
    expect(b.r.captureMemory().vortexGroup).toBe("B")
})
it("fixa o grupo de abertura mesmo com a morte do alvo, troca de mira e retomada",()=>{
    const a=setup()
    a.combat.deadline=1000
    Object.assign(a.enemy,{control:{encounterGroup:"A",engaged:true}})
    a.r.target=a.enemy
    a.r.castAbility()
    a.enemy.active=false
    const verify=(s:ReturnType<typeof setup>)=>{
        const other=s.addEnemy(new Skeleton(s.scene),50,0)
        const same=s.addEnemy(new Skeleton(s.scene),60,0)
        Object.assign(other,{control:{encounterGroup:"B",engaged:true}})
        Object.assign(same,{control:{encounterGroup:"A",engaged:true}})
        s.r.target=other
        const registry=CombatThreatRegistry.of(s.scene)
        expect(registry.intercept(other,other)).toBe(false)
        expect(registry.intercept(same,same)).toBe(true)
    }
    verify(a)
    a.clock.nowMs+=100
    const b=setup()
    Object.assign(b.enemy,{control:{encounterGroup:"B",engaged:true}})
    b.r.target=b.enemy
    b.r.restoreMemory(JSON.parse(JSON.stringify(a.r.captureMemory())))
    expect(b.r.captureMemory().vortex).toBe(a.r.captureMemory().vortex)
    verify(b)
})
it("a IA do clone de retaguarda trata Remulo como último sobrevivente",()=>{
    const {scene,r,u,clock,combat,enemy}=setup()
    Object.assign(enemy,{control:{engaged:true,encounterGroup:"A"}})
    combat.deadline=1000
    u.active=false
    Object.assign(scene,{nav:{geo:[]},summonSerial:0,audioDirector:undefined})
    Object.assign(scene.playerTeam.minions,{activeTraits:[]})
    Object.assign(r,{control:{local:()=>true,destination:{x:1,y:1}},stance:"front"})
    let clone:Chichi|undefined
    scene.events.once("adventure-summon",(unit:Chichi)=>{
        clone=unit
        Reflect.apply(AdventureScene.prototype["bindSummon"],scene,[unit])
    })
    r.health/=2
    r.memory.entries.push({id:"npc:1",name:"chichi",visual:"chichi",placement:"back",hp:0,ad:0,ap:0,roll:1,casts:0})
    r.castAbility()
    Object.assign(clock,{frameDeltaMs:r.memory.wait})
    r.selfUpdate(1)
    expect(clone?.master?.stance).toBe("back")
    expect(r.stance).toBe("front")
    const ai=clone!.control as AdventureCompanion
    ai.decide()
    const mist=clone!.renewingMist!
    expect(mist.target).toBe(r)
    const health=r.health
    mist.update(mist.tickRate)
    expect(r.health).toBeGreaterThan(health)
    r.emit("disengaged")
})
function checkpoint(actions:ReturnType<typeof pendingCombat>,king:ReturnType<typeof pendingCombat>){
    const config={theme:"dark-dungeon",size:"small",seed:4,floor:1} as const
    const catalog={components:()=>["bow"],completed:()=>["armor"],combinationResultFor:()=>null}
    const map=generate(config),layout=economyLayout(map,config),geo=new DungeonGeometry(map)
    const economy=new AdventureEconomy(new AdventureLoot(config,catalog),new Map(layout.chests.map(c=>[c.id,c.source])),["remulo"])
    const roster=new AdventureRoster()
    roster.seat("remulo").wallet=economy.players.get("remulo")!
    const save=roster.snapshot(config,[])
    const base={...world(map.room("entrada")),health:70,mana:1,energy:2,rage:3,shield:0,facing:"down" as const,items:[],protection:0}
    save.version=2
    save.goldRemainder=0
    save.generator=2
    save.floor={
        doors:geo.doors.map(d=>d.elapsed),memory:new DungeonVisibility(geo).snapshot(),encounters:[],layout,shots:[],
        actors:[{...base,id:"king",name:"skeleton_king",active:true,actions:king},
            {...base,id:"remulo",name:"remulo",active:true,actions}],
        economy:economy.snapshot(),selection:{revision:1,serial:0,roll:0,offer:undefined,lastOffer:undefined},
        expedition:{phase:"battle",channels:[],revision:0,group:undefined,vote:undefined,
            boss:{index:0,enraged:false,cooldown:100,strike:undefined,damage:0}},
    }
    let raw:string|null=null
    const store={getItem:()=>raw,setItem:(_:string,value:string)=>{raw=value},removeItem:()=>{raw=null}}
    new AdventurePersistence(catalog,store).write(undefined,save)
    return new AdventurePersistence(catalog,store).read()!.floor!.actors.find(a=>a.name==="remulo")!.actions
}
it("grava Banguelo e retoma entre Eclipse e Aurora sem repetir o primeiro contato",()=>{
    const a=setup()
    a.r.memory.entries.push({id:"npc:1",name:"kirido",visual:"kirido",placement:"front",hp:0,ad:0,ap:0,roll:1,casts:0,dual:dualDuration})
    a.r.restoreReplay("npc:1")
    a.r.memory.entries.push({id:"npc:2",name:"banguela",visual:"banguela",placement:"back",hp:0,ad:0,ap:0,roll:1,casts:0})
    a.r.restoreReplay("npc:2")
    a.r.target=a.enemy
    Object.assign(a.r,{anims:{get:()=>undefined}})
    a.r.startAttack()
    const key=a.r.animator.keyFor("attacking1")
    const index=a.r.animator.impactFrame("attacking1")
    Object.assign(a.r,{anims:{currentAnim:{key},currentFrame:{index},accumulator:0,nextTick:1}})
    a.r.emit("animationupdate",{key},{index})
    const ids=new Map<Creature,string>([[a.r,"remulo"],[a.enemy,"king"]])
    const save=checkpoint(pendingCombat(a.r,ids,1),pendingCombat(a.enemy,ids,1))
    expect(save.aurora).toBe("king")
    expect(save.replays).toContainEqual({id:"npc:2",action:{orbs:[]}})
    const b=setup()
    Object.assign(b.r,{anims:{get:()=>undefined},control:{validFollowUp:()=>true}})
    b.r.restoreMemory(save.memory!)
    const hits=vi.spyOn(b.r,"onAttackLand")
    resumeCombat(b.r,save,new Map<string,Creature>([["remulo",b.r],["king",b.enemy]]))
    b.r.emit("animationupdate",{key},{index})
    expect(hits).not.toHaveBeenCalled()
    b.r.emit("animationupdate",{key},{index:auroraFrame})
    b.r.emit("animationupdate",{key},{index:auroraFrame+1})
    expect(hits).toHaveBeenCalledTimes(1)
    expect(hits.mock.calls[0][1]).toBe(b.enemy)
})
it("restaura uma conjuração de Jacrost durante a sequência, sem relançá-la",()=>{
    const a=setup()
    a.combat.deadline=1000
    a.r.memory.entries.push({name:"jacrost",id:"npc:1",visual:"jacrost",placement:"back",roll:8,hp:10,ad:2,ap:3,casts:0})
    a.r.castAbility()
    Object.assign(a.clock,{frameDeltaMs:a.r.memory.wait})
    a.r.selfUpdate(1)
    const save=JSON.parse(JSON.stringify(pendingCombat(a.r,new Map([[a.r,a.r.id]]),1)))
    expect(save.replays[0].action.storm.impacted).toBe(false)
    const b=setup()
    b.combat.deadline=1000
    const cast=vi.spyOn(b.r,"castAbility")
    b.r.restoreMemory(save.memory)
    resumeCombat(b.r,save,new Map([[b.r.id,b.r]]))
    expect(b.r.casting).toBe(true)
    expect(cast).not.toHaveBeenCalled()
    expect(pendingCombat(b.r,new Map([[b.r,b.r.id]]),1).replays).toEqual(save.replays)
})
