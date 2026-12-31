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
import { adventure } from '../support/cassioArena'
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { markVictim, rites } from "../../src/game/creature/classes/LastRites"
import { AdventureCompanion, leash } from "../../src/game/systems/Adventure/Party/AdventureCompanion"
import type { DungeonNavigation } from "../../src/game/systems/Adventure/Dungeon/DungeonNavigation"
import { Cassio } from "../../src/game/creature/classes/Cassio"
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
it("rechecks the door before going in",()=>{
    const {u,t,charge,frame,walls}=adventure()
    charge()
    walls.push({x:165,y:0,width:25,height:500})
    frame(rites.hidden)
    expect(u.casting).toBe(false)
    expect(t.health).toBe(t.maxHealth)
    expect(u.x).toBe(100)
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
