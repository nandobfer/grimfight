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
import { setup } from '../support/cassioArena'
import { rites } from '../../src/game/creature/classes/LastRites'
import { MonsterRegistry } from '../../src/game/creature/monsters/MonsterRegistry'
import { Cassio } from "../../src/game/creature/classes/Cassio"
import { Nightedge } from "../../src/game/systems/Items/completed/Nightedge"
import { LastRitesFx } from "../../src/game/fx/LastRitesFx"
it("two natural casts, exact boundaries and independent hits",()=>{
    const {u,t,charge,frame,fx}=setup()
    const start=vi.spyOn(u,"canStartAbility"), calls:number[]=[]
    start.mockImplementation(()=>{calls.push(u.mana);return Object.getPrototypeOf(u).canStartAbility.call(u)})
    const hits=vi.spyOn(t,"takeDamage"),cast=vi.fn()
    u.on("cast",cast)
    const graphics=new Set()
    for(let n=1;n<=2;n++){
        frame(0)
        expect(cast).toHaveBeenCalledTimes(n-1)
        t.target=u
        charge()
        expect(calls[n-1]).toBe(u.maxMana)
        expect(cast).toHaveBeenCalledTimes(n)
        expect(u.mana).toBe(0)
        expect(t.target).not.toBe(u)
        frame(rites.hidden-1)
        expect(u).toMatchObject({visible:false,active:true,canBeTargeted:false,isInvulnerable:true})
        expect(u.takeDamage(50,t,"normal")).toBe(0)
        const hp=t.health
        expect(hits).toHaveBeenCalledTimes(n-1)
        frame(1)
        expect(u).toMatchObject({visible:true,canBeTargeted:true,isInvulnerable:false,casting:true})
        expect(t.health).toBeLessThan(hp)
        expect(hits.mock.calls.at(-1)?.[2]).toBe("holy")
        graphics.add(fx.findLast(f=>f.sprite==="fx-last-rites-cross"))
        expect(graphics.size).toBe(n)
        expect(u.x).not.toBe(100)
        frame(rites.exposed-1)
        expect(u.casting).toBe(true)
        frame(1)
        expect(u).toMatchObject({x:100,y:100,casting:false,manaLocked:false})
        expect(u.target).toBe(t)
        expect(hits).toHaveBeenCalledTimes(n)
    }
})
it("reselects within the battle without a second cast",()=>{
    const {u,t,scene,addEnemy,charge,frame}=setup()
    const far=addEnemy(MonsterRegistry.create("skeleton",scene),900,200)
    far.moveLocked=true
    far.health=100
    far.maxHealth=1000
    t.health=40
    t.maxHealth=100
    charge()
    expect(u.ritual?.victim).toBe(far)
    far.die()
    frame(rites.hidden)
    expect(t.health).toBeLessThan(40)
})
it("keeps full mana without an eligible target",()=>{
    const {u,t,frame}=setup()
    t.canBeTargeted=false
    for(let i=0;i<300;i++)frame(50)
    expect(u.mana).toBe(u.maxMana)
    expect(u.casting).toBe(false)
    t.canBeTargeted=true
    frame(1)
    expect(u.ritual?.victim).toBe(t)
})
it("abandons the strike if the last victim becomes immune",()=>{
    const {u,t,frame,charge}=setup()
    charge()
    t.canBeTargeted=false
    frame(rites.hidden)
    expect(t.health).toBe(t.maxHealth)
    expect(u).toMatchObject({x:100,y:100,visible:true,casting:false,canBeTargeted:true,manaLocked:false})
    expect(u.ritual).toBeUndefined()
})
it("two simultaneous rites share the post-physics listener, never the mark or cancellation",()=>{
    const {u,t,scene,addPlayer,charge,frame,fx}=setup()
    const other=addPlayer(new Cassio(scene,"other"),100,200)
    const initial=scene.events.listenerCount("postupdate")
    charge()
    expect(other.ritual?.victim).toBe(t)
    expect(scene.events.listenerCount("postupdate")).toBe(initial+1)
    const marks=fx.filter(f=>f.sprite==="fx-last-rites-mark")
    expect(marks).toHaveLength(2)
    u.reset()
    expect(marks.filter(m=>m.active)).toHaveLength(1)
    const hits=vi.spyOn(t,"takeDamage")
    frame(rites.hidden)
    expect(hits).toHaveBeenCalledTimes(1)
    expect(hits.mock.calls[0][1]).toBe(other)
    expect(scene.events.listenerCount("postupdate")).toBe(initial)
})
it.each([1,rites.hidden+1])("freeze at %i ms releases the execution exactly once",elapsed=>{
    const {u,t,frame,charge}=setup()
    // Arcade Body.reset also moves its GameObject, including after frozen listeners.
    const body = {x:u.x,y:u.y}
    u.body.reset=(x:number,y:number)=>{
        u.setPosition(x,y)
        Object.assign(body,{x,y})
    }
    charge()
    frame(elapsed)
    const hp=t.health
    u.frozen=true
    expect(u).toMatchObject({visible:true,canBeTargeted:true,isInvulnerable:false,casting:false,moveLocked:false,x:100,y:100})
    expect(body).toEqual({x:100,y:100})
    frame(rites.exposed+rites.hidden)
    expect(t.health).toBe(hp)
    expect(u.ritual).toBeUndefined()
})
it("returns to the cast position and shatters on the lethal hit before preparation",()=>{
    const {u,t,scene,frame,charge,fx}=setup()
    const added=vi.fn()
    scene.add.existing=added
    u.boardX=45
    u.boardY=55
    t.health=1
    charge()
    const origin=u.ritual!.origin
    const listeners=scene.events.listenerCount("gameover")
    expect(origin).not.toEqual({x:u.boardX,y:u.boardY})
    frame(rites.hidden)
    expect(t.active).toBe(false)
    expect(scene.state).toBe("idle")
    expect(u).toMatchObject({...origin,casting:false,moveLocked:false})
    expect(u.ritual).toBeUndefined()
    const bursts=added.mock.calls.map(([o])=>o).filter(o=>o instanceof LastRitesFx && o.sprite==="fx-last-rites-shatter")
    expect(bursts).toHaveLength(1)
    expect(bursts[0].active).toBe(true)
    expect(fx).not.toContain(bursts[0])
    expect(scene.events.listenerCount("gameover")).toBe(listeners+1)
    scene.changeState("idle") // resetFloor repeats idle during preparation
    expect(bursts[0].active).toBe(true)
    scene.changeState("fighting")
    expect(bursts[0].active).toBe(false)
    expect(scene.events.listenerCount("gameover")).toBe(listeners)
})
it.each([false,true])("hides equipment until reveal or interruption (interrupt=%s)",interrupt=>{
    const {u,scene,frame,charge}=setup()
    const border=new Phaser.GameObjects.Sprite(scene,0,0,"border")
    Object.assign(scene,{inventoryBag:undefined})
    Object.assign(border,{setStrokeStyle:()=>border})
    Object.assign(scene.add,{
        image:(x:number,y:number,key:string)=>new Phaser.GameObjects.Sprite(scene,x,y,key),
        rectangle:()=>border,
    })
    const item=new Nightedge(scene)
    u.equipItem(item,true)
    item.snapToCreature(u)
    expect(item.sprite.visible).toBe(true)
    const reset=vi.spyOn(item,"resetTooltip")
    expect(border.visible).toBe(false)
    item.sprite.emit("pointerover",{x:item.sprite.x,y:item.sprite.y})
    expect(border.visible).toBe(true)
    charge()
    expect(item.sprite.visible).toBe(false)
    expect(border.visible).toBe(false)
    expect(reset).toHaveBeenCalledOnce()
    if(interrupt)u.frozen=true
    else frame(rites.hidden)
    expect(item.sprite.visible).toBe(true)
    expect(border.visible).toBe(false)
    expect(u.items.has(item)).toBe(true)
})
it("revalidates a living mark without switching to a newly injured foe",()=>{
    const {u,t,scene,charge,addEnemy,frame}=setup()
    const other=addEnemy(MonsterRegistry.create("skeleton",scene),800,100)
    other.moveLocked=true
    charge()
    expect(u.ritual?.victim).toBe(t)
    other.health/=4
    frame(rites.hidden)
    expect(t.health).toBeLessThan(t.maxHealth)
    const hp=u.health
    u.takeDamage(10,t,"normal")
    expect(u.health).toBeLessThan(hp)
})
