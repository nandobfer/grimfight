import {EventEmitter} from "node:events"
import {afterEach,vi} from "vitest"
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
const {Filomena}=await import('../../src/game/creature/classes/Filomena')
const {EventBus}=await import("../../src/game/tools/EventBus")
const cleanups=new Set<()=>void>()
afterEach(()=>{
    for(const cleanup of cleanups)cleanup()
    cleanups.clear()
    EventBus.emit("gamestate","idle")
    vi.restoreAllMocks()
})
export function nest(){
    const arena=createCombatArena()
    Object.assign(arena.scene,{events:new EventEmitter()})
    arena.scene.combatClock=new CombatClock()
    cleanups.add(()=>arena.scene.events.emit("gamestate","idle"))
    const u=arena.addPlayer(CharacterRegistry.create('filomena',arena.scene,'k') as InstanceType<typeof Filomena>)
    const enemy=arena.addEnemy(MonsterRegistry.create('skeleton',arena.scene),32,0)
    enemy.health=enemy.maxHealth=100000
    u.target=enemy;enemy.target=u
    const tick=(index:number)=>u.emit('animationupdate',{key:arena.lastPlay(u)},{index})
    const add=(x=64)=>{
        const t=arena.addEnemy(MonsterRegistry.create('skeleton',arena.scene),x,0)
        t.health=t.maxHealth=100000
        return t
    }
    return {...arena,u,enemy,tick,add}
}
