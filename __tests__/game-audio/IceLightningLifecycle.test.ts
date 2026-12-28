import { expect,it,vi } from "vitest"
import { iceArena } from "./iceArena"
import { Freeze } from "../../src/game/objects/StatusEffect/Freeze"
import { Blizzard } from "../../src/game/fx/Blizzard"
import { Ymir } from "../../src/game/creature/classes/Ymir"
import { Jacrost } from "../../src/game/creature/classes/Jacrost"

it("mantém uma prisão por alvo até a expiração final e limpa sem ruptura na morte",()=>{
    const a=iceArena(),u=a.hero("jadis")
    const layers=[100,200].map(ms=>new Freeze(a.enemy,u,ms))
    layers.forEach(l=>l.start())
    layers[1].expire()
    expect(a.startPersistent).toHaveBeenCalledOnce()
    expect(a.stopPersistent).not.toHaveBeenCalled()
    layers[0].update(layers[0].duration)
    expect(a.stopPersistent).toHaveBeenCalledOnce()
    const saved=new Freeze(a.enemy,u,100,undefined,true)
    saved.start()
    a.enemy.health=0
    saved.expire()
    expect(a.cues()).toEqual(["freeze","shatter"])
    expect(a.stopPersistent).toHaveBeenCalledTimes(2)
})
it("as tempestades sobrevivem à conjuradora e terminam independentemente",()=>{
    const a=iceArena(),u=a.hero("jadis")
    const one=new Blizzard(u,a.enemy,1,1),two=new Blizzard(u,a.enemy,1,1)
    u.active=false
    a.ice.sync()
    expect(a.stopPersistent).not.toHaveBeenCalled()
    const [first,second]=a.startPersistent.mock.calls
    expect(first[0]).not.toBe(second[0])
    two.destroy()
    expect(a.stopPersistent.mock.calls).toEqual([[second[0]]])
    one.destroy()
    expect(a.stopPersistent.mock.calls[1][0]).toBe(first[0])
    expect(a.cues()).toEqual([])
})
function counter(a:ReturnType<typeof iceArena>){
    const add=vi.fn(()=>({stop:vi.fn(),remove:vi.fn()}))
    Object.assign(a.scene.tweens,{addCounter:add})
    return ()=>Reflect.get(add.mock.calls,0)[0]
}
it("a onda fica no ponto de liberação após interromper a pose e retoma no progresso salvo",()=>{
    const a=iceArena(),u=a.hero("ymir") as Ymir
    const tween=counter(a)
    u.castAbility()
    u.emit("frozen")
    expect(u.casting).toBe(false)
    expect(a.stopPersistent).not.toHaveBeenCalled()
    tween().onComplete()
    expect(a.stopPersistent).toHaveBeenCalledOnce()
    u.releaseNova({x:9,y:8,progress:.6,hit:new Set()})
    expect(a.ice.capture([u])[0]).toMatchObject({key:"novaWave",x:9,y:8,progress:.6})
    expect(a.cues()).toEqual(["novaStart"])
    a.scene.events.emit("gamestate","idle")
    expect(a.stopPersistent).toHaveBeenCalledTimes(2)
})
it.each([false,true])("Jacrost respeita o impacto consumido: %s",impacted=>{
    const a=iceArena(),u=a.hero("jacrost") as Jacrost
    const tween=counter(a)
    u.resumeStorm({elapsed:1,impacted})
    tween().onUpdate({getValue:()=>1})
    tween().onUpdate({getValue:()=>1})
    expect(a.cues().filter(k=>k==="frostShield")).toHaveLength(impacted?0:1)
    u.emit("frozen")
    expect(a.stopPersistent).toHaveBeenCalledWith(a.startPersistent.mock.calls[0][0])
})
