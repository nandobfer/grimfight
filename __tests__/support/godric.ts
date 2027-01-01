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

export function battle(){
    const arena=createCombatArena()
    const add=(name:string)=>arena.addPlayer(CharacterRegistry.create(name,arena.scene,name))
    const u=add("godric"),enemy=arena.addEnemy(MonsterRegistry.create("skeleton",arena.scene),32,0)
    enemy.maxHealth=enemy.health=100000
    u.target=enemy
    const emit=vi.fn()
    Object.assign(arena.scene,{audioDirector:{emit}})
    const cast=()=>{
        for(let i=0;i<200 && !u.casting;i++)u.regenMana(100)
        if(!u.casting)throw Error("No prayer")
    }
    return {...arena,u,enemy,add,cast,emit}
}
