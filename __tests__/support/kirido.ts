import {EventEmitter} from "node:events"
import {vi} from "vitest"
const runtime=await vi.hoisted(async()=>{
    const {createPhaserRuntimeStub}=await import("./phaserRuntimeStub")
    return Object.assign(globalThis,{Phaser:createPhaserRuntimeStub()}).Phaser
})
vi.mock("phaser",()=>new Proxy({default:runtime},{get:(o,k)=>k in o?Reflect.get(o,k):Reflect.get(runtime,k),has:()=>true}))
await import("../../src/game/scenes/Game")
const {createCombatArena}=await import("./combatArena")
const {CharacterRegistry}=await import("../../src/game/creature/CharacterRegistry")
const {MonsterRegistry}=await import("../../src/game/creature/monsters/MonsterRegistry")
const {CombatClock}=await import('../../src/game/systems/CombatClock')
const {Kirido}=await import('../../src/game/creature/classes/Kirido')
export function duel(){
    const arena=createCombatArena()
    Object.assign(arena.scene,{events:new EventEmitter()})
    arena.scene.combatClock=new CombatClock()
    const u=arena.addPlayer(CharacterRegistry.create('kirido',arena.scene,'k') as InstanceType<typeof Kirido>)
    const enemy=arena.addEnemy(MonsterRegistry.create('skeleton',arena.scene),32,0)
    enemy.health=enemy.maxHealth=100000
    u.target=enemy;enemy.target=u
    const tick=(index:number)=>u.emit('animationupdate',{key:arena.lastPlay(u)},{index})
    return {...arena,u,enemy,tick}
}
