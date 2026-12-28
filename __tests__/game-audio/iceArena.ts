import { vi } from "vitest"
import { EventEmitter } from "node:events"
const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis, { Phaser: createPhaserRuntimeStub() }).Phaser
})
vi.mock("phaser",()=>new Proxy({__esModule:true},{
    get:(o,k)=>k==="default"?runtime:k in o?Reflect.get(o,k):Reflect.get(runtime,k),
    has:()=>true
}))
import { createCombatArena } from "../support/combatArena"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { IceLightningAudio } from "../../src/game/systems/Audio/IceLightningAudio"

export function iceArena(){
    const world=createCombatArena()
    const {scene}=world
    const ice=new IceLightningAudio(scene)
    const audio={ice,emit:vi.fn(),play:vi.fn(),canHear:vi.fn(()=>true),startPersistent:vi.fn(),movePersistent:vi.fn(),stopPersistent:vi.fn()}
    Object.assign(scene,{audioDirector:audio,events:new EventEmitter()})
    const enemy=world.addEnemy(MonsterRegistry.create("zombie",scene),50,20)
    enemy.health=100000
    const hero=(name:string)=>{
        const u=world.addPlayer(CharacterRegistry.create(name,scene,name))
        u.target=enemy
        return u
    }
    return {...world,...audio,enemy,hero,cues:()=>audio.emit.mock.calls.map(([key])=>key)}
}
