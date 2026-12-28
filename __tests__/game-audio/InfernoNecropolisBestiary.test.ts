import { it, expect, vi } from "vitest"
const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis, { Phaser: createPhaserRuntimeStub() }).Phaser
})
vi.mock("phaser",()=>new Proxy({__esModule:true},{
    get:(o,k)=>k==="default"?runtime:k in o?Reflect.get(o,k):Reflect.get(runtime,k),has:()=>true,
}))
import { createCombatArena } from "../support/combatArena"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { Summon } from "../../src/game/systems/Summon"
import { BestiaryMovement } from "../../src/game/systems/Audio/BestiaryMovement"
import { species14 } from "../../src/game/systems/Audio/InfernoNecropolisCatalog"
import { announce, attackFrame } from "../../src/game/systems/Audio/CombatAudio"
import { underworldStrike,resolveUnderworld } from "../../src/game/systems/MonsterAttacks/UnderworldStrike"
import { reinforcementLimits } from "../../src/game/systems/MonsterAttacks/EnemyGuards"
import { generate } from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"
import { encounters } from "../../src/game/systems/Adventure/Dungeon/DungeonEncounters"
import { Deathbolt } from "../../src/game/objects/Projectile/Deathbolt"

function setup(name:string){
    const arena=createCombatArena()
    const {scene}=arena
    const emit=vi.fn()
    Object.assign(scene,{audioDirector:{emit,cancelCue:vi.fn(),canHear:()=>true}})
    const actor=arena.addEnemy(MonsterRegistry.create(name,scene),220,220)
    const hero=arena.addPlayer(CharacterRegistry.create("frank",scene,"hero"),250,220)
    hero.health=100000
    actor.target=hero
    return {...arena,actor,hero,emit,keys:()=>emit.mock.calls.map(([key])=>key)}
}
it.each(Object.entries(species14))("%s: passo, partida, defesa, reação e morte",(name,s)=>{
    const {scene,actor,hero,keys,emit}=setup(name)
    const movement=new BestiaryMovement()
    const moving={scene:{audioDirector:{emit},state:"fighting",combatClock:{nowMs:0}},active:true,name,
        body:{velocity:{x:100,y:0}},x:0,y:0,moving:true}
    movement.update(moving as unknown as typeof actor)
    moving.x=20;moving.scene.combatClock.nowMs=200
    movement.update(moving as unknown as typeof actor)
    expect(keys()).toEqual([s.step])
    if(name==="wraith"){
        new Deathbolt(scene,actor.x,actor.y,actor).resumeFlight(0)
        expect(keys()).toEqual([s.step])
        actor.landAttack()
    }else attackFrame(actor,hero,"attacking1",()=>{})()
    expect(keys().at(-1)).toBe(s.attack)
    expect(emit.mock.calls.at(-1)?.[4]).toBe(hero)
    actor.shield=10000
    actor.takeDamage(10,hero,"normal",false,true,"hit","basic-attack")
    expect(keys()).toContain("absorb")
    actor.shield=0
    actor.takeDamage(1000000,hero,"normal",false,true,"hit","basic-attack")
    expect(keys()).toContain(s.reaction)
    expect(keys()).toContain(s.death)
})
it.each(["wraith","infernal_brute"])("anúncio, esquiva e impacto único de %s",name=>{
    const {actor,hero,keys,addPlayer,scene}=setup(name)
    const second=addPlayer(CharacterRegistry.create("frank",scene,"other"),hero.x,hero.y)
    const s=underworldStrike(actor,hero,true)!
    const spirit=name==="wraith"
    actor.health=actor.maxHealth/2
    Object.assign(scene.audioDirector!,{hero:second})
    announce(actor,s,[hero,second])
    expect(scene.audioDirector!.emit).toHaveBeenCalledWith(expect.any(String),expect.anything(),actor,false,second,
        expect.any(Number),undefined,[hero,second])
    expect(keys()).toEqual([spirit?"spectralDraw":"hammerLift"])
    resolveUnderworld(actor,s,[hero,second],()=>true)
    expect(keys().filter(k=>k===(spirit?"spectralBurst":"hammerBreak"))).toHaveLength(1)
    expect(keys().filter(k=>k==="spectralReturn")).toHaveLength(spirit?1:0)
    announce(actor,s,[hero])
    hero.x+=1000
    resolveUnderworld(actor,s,[hero],()=>true)
    expect(keys()).toContain("evade")
    expect(keys().filter(k=>k==="spectralReturn")).toHaveLength(spirit?1:0)
})
it("Lich confirma guardas posicionados, respeita limite e não toca raiseBones",()=>{
    const {actor,keys,emit}=setup("lich")
    const limit=reinforcementLimits.lich.active
    for(let i=0;i<limit;i++){
        const guard=Summon.guard(actor)
        expect(guard).toBeDefined()
        expect(emit.mock.calls.at(-1)?.[4]).toBe(guard)
    }
    expect(Summon.guard(actor)).toBeUndefined()
    expect(keys()).toEqual(Array(limit).fill("lichGuard"))
})
it("localiza o necromante do roteiro",()=>{
    const config={theme:"necropolis",seed:42,size:"small",floor:1} as const
    const groups=encounters(generate(config,24),config,MonsterRegistry.definitions())
    expect(groups.flatMap(g=>g.members.map(m=>m.name))).toContain("skeleton_necromancer")
})
