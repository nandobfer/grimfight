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
import { BestiaryMovement } from "../../src/game/systems/Audio/BestiaryMovement"
import { generate } from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"
import { encounters } from "../../src/game/systems/Adventure/Dungeon/DungeonEncounters"
import { species16 } from "../../src/game/systems/Audio/DragonsLairCatalog"
import { attackFrame } from "../../src/game/systems/Audio/CombatAudio"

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
it.each(Object.entries(species16))("%s: passo, partida, defesa, reação e morte",(name,s)=>{
    const {actor,hero,keys,emit}=setup(name)
    const movement=new BestiaryMovement()
    const moving={scene:{audioDirector:{emit},state:"fighting",combatClock:{nowMs:0}},active:true,name,
        body:{velocity:{x:100,y:0}},x:0,y:0,moving:true}
    movement.update(moving as unknown as typeof actor)
    moving.x=20;moving.scene.combatClock.nowMs=200
    movement.update(moving as unknown as typeof actor)
    expect(keys()).toEqual([s.step])
    Object.assign(moving,{control:{},moving:false})
    moving.x+=30;moving.scene.combatClock.nowMs+=300
    movement.update(moving as unknown as typeof actor)
    expect(keys()).toEqual([s.step,s.step])
    attackFrame(actor,hero,"attacking1",()=>{})()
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
it("confere as espécies comuns do roteiro da seed 186",()=>{
    const config={theme:"dragons-lair",size:"small",floor:1,seed:186} as const
    const groups=encounters(generate(config),config,MonsterRegistry.definitions())
    expect(groups.flatMap(g=>g.members.map(m=>m.name))).toEqual(expect.arrayContaining(["kobold_raider","kobold_bomber","drake"]))
})
