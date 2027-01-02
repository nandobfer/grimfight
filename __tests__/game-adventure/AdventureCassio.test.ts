import { expect, it, vi } from "vitest"
const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis, { Phaser: createPhaserRuntimeStub() }).Phaser
})
vi.mock(
    "phaser",
    () =>
        new Proxy(
            { __esModule: true },
            { get: (o, k) => (k === "default" ? runtime : k in o ? Reflect.get(o, k) : Reflect.get(runtime, k)), has: () => true },
        ),
)
import { adventure, atlasBody, riteCases } from '../support/cassioArena'
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { destination, eligibleVictim, markVictim, rites } from "../../src/game/creature/classes/LastRites"
import { AdventureBoss } from "../../src/game/systems/Adventure/Expedition/AdventureBoss"
import { AdventureController } from "../../src/game/systems/Adventure/AdventureController"
import { CombatClock } from "../../src/game/systems/CombatClock"
import { AdventureCompanion, leash } from "../../src/game/systems/Adventure/Party/AdventureCompanion"
import type { DungeonNavigation } from "../../src/game/systems/Adventure/Dungeon/DungeonNavigation"
import { Cassio } from "../../src/game/creature/classes/Cassio"
riteCases(adventure)
it.each([false,true])("lands between rays in a wall-bounded opening (indexed=%s)",indexed=>{
    const {u,t,scene,addPlayer,charge,frame,walls,encounter}=adventure()
    scene.arenaBounds={left:0,top:0,right:262,bottom:192}
    const origin={x:35,y:50}
    atlasBody(u)
    u.teleportTo(origin.x,origin.y)
    t.setScale(3)
    atlasBody(t)
    t.teleportTo(166,144)
    const blocker=addPlayer(MonsterRegistry.create("skeleton",scene),32,116)
    atlasBody(blocker)
    blocker.moveLocked=blocker.attackLocked=blocker.manaLocked=true
    walls.push({x:0,y:0,width:20,height:2},{x:0,y:67,width:20,height:32})
    if(indexed) u.control=new AdventureController(u,encounter,{
        nearby:(a,b)=>walls.filter(w=>w.x+w.width>=Math.min(a.x,b.x) && w.x<=Math.max(a.x,b.x)
            && w.y+w.height>=Math.min(a.y,b.y) && w.y<=Math.max(a.y,b.y))
    })
    charge()
    t.facing="right"
    const hp=t.health
    frame(rites.hidden)
    expect(u).not.toMatchObject(origin)
    expect(u.x).toBeGreaterThanOrEqual(32)
    expect(u.x).toBeLessThanOrEqual(38)
    expect(u.y).toBeGreaterThanOrEqual(50)
    expect(u.y).toBeLessThanOrEqual(51)
    expect(u.control?.clearLine(u,t)).toBe(true)
    expect(u.control?.ritesPath?.(origin)).toBe(true)
    expect(t.health).toBeLessThan(hp)
    frame(rites.exposed)
    expect(u).toMatchObject(origin)
})
it("retains a distant survivor for auto attack and yields to manual aim",()=>{
    const {scene,u,t,addEnemy,encounter,control,charge,frame}=adventure()
    const far=addEnemy(MonsterRegistry.create("skeleton",scene),460,100)
    far.control=t.control
    far.maxHealth=10000
    far.health=5000
    far.moveLocked=true
    const command={encounterId:"room",playerId:"guest",sequence:1,moveX:0,moveY:0,aimX:0,aimY:0,aimSource:"mouse" as const}
    encounter.submit(command)
    const view={x:0,y:0,width:600,height:600}
    control.prepare(view,"cassio")
    charge()
    expect(u.ritual?.victim).toBe(far)
    frame(rites.hidden)
    frame(rites.exposed)
    expect(u.target).toBe(t)
    expect(u.priorityTarget).toBe(far)
    u.teleportTo(320,100)
    frame(1)
    expect(u.target).toBe(far)
    encounter.submit({...command,sequence:2,aimX:-1})
    control.prepare(view,"cassio")
    frame(1)
    expect(u.target).toBe(t)
})
it("a companion keeps to its leader and cannot begin while evading",()=>{
    const {scene,u,t,addPlayer,walls,encounter}=adventure()
    const npc=addPlayer(new Cassio(scene,"npc"),130,100)
    const control=new AdventureCompanion(npc,encounter,{geo:walls} as unknown as DungeonNavigation,1)
    npc.control=control
    npc.target=t
    control.leader=u
    expect(markVictim(npc)).toBe(t)
    control.state="Esquivando"
    expect(control.canCast()).toBe(false)
    u.teleportTo(t.x+leash+1,t.y)
    expect(markVictim(npc)).toBeUndefined()
})
it("ignores weaker opponents from another pack and includes summoned minions",()=>{
    const {scene,u,t,enemyTeam,addEnemy}=adventure()
    const other=addEnemy(MonsterRegistry.create("skeleton",scene),140,120)
    other.health=1
    other.control={...t.control!,encounterGroup:"other",engaged:true}
    u.target=t
    expect(markVictim(u)).toBe(t)
    const minion=MonsterRegistry.create("skeleton",scene)
    enemyTeam.minions.add(minion)
    minion.refreshStats()
    minion.master=t
    minion.teleportTo(410,100)
    minion.health=minion.maxHealth/2
    expect(markVictim(u)).toBe(minion)
    minion.setVisible(false)
    expect(markVictim(u)).toBe(t)
})
it("reselects a summoned survivor in the original group after the mark dies",()=>{
    const {u,t,scene,enemyTeam,addEnemy,charge,frame,encounter,walls}=adventure()
    charge()
    const other=addEnemy(MonsterRegistry.create("skeleton",scene),110,220)
    other.control=Object.assign(new AdventureController(other,encounter,walls),{encounterGroup:"other",engaged:true})
    other.health=1
    const master=addEnemy(MonsterRegistry.create("skeleton",scene),350,100)
    master.control=Object.assign(new AdventureController(master,encounter,walls),{encounterGroup:"pack",engaged:true})
    const minion=MonsterRegistry.create("skeleton",scene)
    enemyTeam.minions.add(minion)
    minion.master=master
    minion.refreshStats()
    minion.teleportTo(220,100)
    minion.maxHealth=10000
    minion.health=5000
    t.die()
    frame(rites.hidden)
    expect(u.ritual?.victim).toBe(minion)
    expect(minion.health).toBeLessThan(5000)
    expect(other.health).toBe(1)
    frame(rites.exposed)
})
it("rechecks the door before going in",()=>{
    const {u,t,charge,frame,walls}=adventure()
    charge()
    walls.push({x:165,y:0,width:25,height:500})
    frame(rites.hidden)
    expect(u.casting).toBe(false)
    expect(t.health).toBe(t.maxHealth)
    expect(u.x).toBe(100)
})
it("keeps the visible mark when a slit blocks the body",()=>{
    const {scene,u,t,charge,frame,walls,addEnemy}=adventure()
    const open=addEnemy(MonsterRegistry.create("skeleton",scene),100,240)
    open.control=t.control
    open.moveLocked=true
    open.maxHealth=open.health=5000
    t.health/=2
    charge()
    expect(u.ritual?.victim).toBe(t)
    walls.push({x:150,y:0,width:15,height:98},{x:150,y:102,width:15,height:400})
    expect(eligibleVictim(u,t)).toBe(true)
    expect(destination(u,t,t)).toBeUndefined()
    const before=t.health
    frame(rites.hidden)
    expect(u.ritual?.victim).toBe(t)
    expect(u.x).toBe(100)
    expect(t.health).toBeLessThan(before)
    expect(open.health).toBe(open.maxHealth)
})
it("a companion respects a warning both before casting and during disappearance",()=>{
    const {scene,u,t,addPlayer,walls,encounter,frame}=adventure()
    scene.combatClock=new CombatClock()
    const leader=addPlayer(new Cassio(scene,"leader"),t.x,t.y+50)
    leader.manaLocked=true
    const ai=new AdventureCompanion(u,encounter,{geo:walls,clear:()=>true} as unknown as DungeonNavigation,1)
    u.control=ai
    ai.leader=leader
    Object.assign(scene,{combatProximity:{queryCircle:()=>[t],invalidate:vi.fn()}})
    const boss=new AdventureBoss(t,encounter,walls)
    const duration=rites.hidden+rites.exposed/2
    const warning={origin:{x:t.x,y:t.y},points:[{x:t.x,y:t.y}],kind:0,angle:0,length:0,radius:90,duration,remaining:duration}
    ai.warn(warning)
    expect(ai.canCast()).toBe(false)
    for(let i=0;i<300 && u.mana<u.maxMana;i++)frame(50)
    expect(u.mana).toBe(u.maxMana)
    expect(u.ritual).toBeUndefined()
    ai.warn(undefined)
    expect(ai.canCast()).toBe(true)
    frame(1)
    expect(u.ritual?.phase).toBe("hidden")
    const hp=u.health
    const origin={x:u.x,y:u.y}
    boss.strike=warning
    ai.warn(boss.strike)
    const leaderHp=leader.health
    frame(rites.hidden)
    boss.tick(rites.hidden,[u,leader])
    expect(u.ritual).toBeUndefined()
    expect(u).toMatchObject(origin)
    expect(u.isInvulnerable).toBe(false)
    frame(duration-rites.hidden)
    boss.tick(duration-rites.hidden,[u,leader])
    expect(boss.strike).toBeUndefined()
    expect(leader.health).toBeLessThan(leaderHp)
    expect(u).toMatchObject(origin)
    expect(u.health).toBe(hp)
    expect(t.health).toBe(t.maxHealth)
})
it("returns only on the reachable side when the door closes",()=>{
    const {u,charge,frame,walls}=adventure()
    charge()
    frame(rites.hidden)
    expect(u.ritual?.phase).toBe("exposed")
    walls.push({x:165,y:0,width:25,height:500})
    frame(rites.exposed)
    expect(u.x).toBeGreaterThan(190)
    expect(u.casting).toBe(false)
})
