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
import {Arrow} from "../../src/game/objects/Projectile/Arrow"
import type {Chichi} from "../../src/game/creature/classes/Chichi"
import type {AdventureCompanion} from "../../src/game/systems/Adventure/Party/AdventureCompanion"
import {auroraFrame,dualDuration} from "../../src/game/creature/classes/KiridoCombat"
import type {Creature} from "../../src/game/creature/Creature"

function setup(){
    const {add,u,scene,enemy,addEnemy,overlaps,tweens}=battle()
    const clock={nowMs:1}
    Object.assign(scene,{combatClock:clock,events:new EventEmitter()})
    Object.defineProperty(scene,"usesBoard",{value:false})
    const r=add("remulo") as Remulo
    r.adventureCombat=new AdventureCombatState(r,()=>{})
    return {u,r,scene,clock,enemy,addEnemy,overlaps,tweens,combat:r.adventureCombat}
}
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
it("retoma entre Eclipse e Aurora sem repetir o primeiro contato",()=>{
    const a=setup()
    a.r.memory.entries.push({id:"npc:1",name:"kirido",visual:"kirido",placement:"front",hp:0,ad:0,ap:0,roll:1,casts:0,dual:dualDuration})
    a.r.restoreReplay("npc:1")
    a.r.target=a.enemy
    a.r.startAttack()
    const key=a.r.animator.keyFor("attacking1")
    const index=a.r.animator.impactFrame("attacking1")
    Object.assign(a.r,{anims:{currentAnim:{key},currentFrame:{index},accumulator:0,nextTick:1}})
    a.r.emit("animationupdate",{key},{index})
    const ids=new Map<Creature,string>([[a.r,"player"],[a.enemy,"enemy"]])
    const save=JSON.parse(JSON.stringify(pendingCombat(a.r,ids,1)))
    expect(save.aurora).toBe("enemy")
    const b=setup()
    Object.assign(b.r,{anims:{get:()=>undefined},control:{validFollowUp:()=>true}})
    b.r.restoreMemory(save.memory)
    const hits=vi.spyOn(b.r,"onAttackLand")
    resumeCombat(b.r,save,new Map<string,Creature>([["player",b.r],["enemy",b.enemy]]))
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
