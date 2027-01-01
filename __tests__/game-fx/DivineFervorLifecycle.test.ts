import {expect,it} from "vitest"
import {EventEmitter} from "node:events"
import {battle} from "../support/godric"
import {DivineFervor} from "../../src/game/objects/StatusEffect/DivineFervor"
it.each(["died","destroy","shutdown","reset","expire"])("releases the aura and speed on %s",end=>{
    const {scene,u,cast}=battle()
    const speed=u.attackSpeed,count=()=>scene.events.listenerCount("postupdate")
    Object.assign(scene,{events:new EventEmitter()})
    // Node's stub ignores the Phaser context argument of once(event, fn, context).
    const once=u.once.bind(u)
    Object.assign(u,{once:(key:string,fn:()=>void,context?:object)=>once(key,context?fn.bind(context):fn)})
    const before=count()
    cast()
    const e=DivineFervor.current(u)!
    e.update(900)
    expect(count()).toBe(before+1)
    if(end==="shutdown")scene.events.emit("shutdown")
    else if(end==="reset")u.refreshStats()
    else if(end==="expire")e.update(e.duration)
    else u.emit(end,u)
    expect(count()).toBeLessThanOrEqual(before)
    expect(e.isActive).toBe(false)
    expect(u.attackSpeed).toBeCloseTo(speed)
})
