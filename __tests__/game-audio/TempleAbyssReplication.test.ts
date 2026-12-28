import {it,expect,vi} from "vitest"
import {TempleAbyssAudio,markNative,wireWarning,bodyAction} from "../../src/game/systems/Audio/TempleAbyssAudio"
import type {Creature} from "../../src/game/creature/Creature"
import {nativeNames} from "../../src/game/systems/Audio/TempleAbyssAudioCatalog"
import type {Strike} from "../../src/game/systems/MonsterAttacks/StrikeGeometry"

function setup(name:keyof typeof nativeNames){
    const hero={x:2,y:3,health:1,active:true,visible:true}
    const clock={speed:1,nowMs:0}
    const play=vi.fn((_key,_p,_a,_v,o)=>{o.started?.();return {stop:vi.fn()}})
    const audio={play,hero,audible:()=>true,canHear:()=>true,sees:()=>true,dungeonMetric:vi.fn()}
    const actor={...hero,name,abilityName:nativeNames[name],control:{},scene:{audioDirector:audio,combatClock:clock,
        isAdventureReplica:true,appearance:{theme:"abyssal-void"}}} as unknown as Creature
    const s:Strike={kind:0,origin:{x:0,y:0},length:20,radius:15,angle:0,points:[hero],duration:700,
        remaining:600,name:actor.abilityName,landing:{x:5,y:6}}
    markNative(s,4)
    const wire=wireWarning(s)!
    actor.control!.warning=wire
    return {wire,s,actor,hero,clock,play,replica:new TempleAbyssAudio()}
}
it.each(Object.keys(nativeNames) as (keyof typeof nativeNames)[])("%s: omissão, retorno, vítima e confirmação única",name=>{
    const {actor,hero,wire,s,replica,play,clock}=setup(name)
    expect(structuredClone(s).commonSequence).toBeUndefined()
    replica.observe(actor,wire,false,100)
    replica.reveal(20)
    expect(play.mock.calls[0][4].victim).toBe(hero)
    expect(play.mock.calls[1][4].timing().duration).toBeCloseTo(.5)
    actor.visible=false
    replica.reveal()
    actor.visible=true
    clock.nowMs=200
    replica.observe(actor,wire,false,0)
    replica.reveal()
    expect(play.mock.calls.at(-1)![4].timing().duration).toBeCloseTo(.3)
    replica.confirm(actor,3,10)
    replica.confirm(actor,4,10)
    replica.confirm(actor,4,10)
    expect(play.mock.calls.map(c=>c[0])).toEqual(["warning","build","build","burst","tail"].map(p=>`${name}-${p}`))
    if(name==="abyssal_crawler")expect(play.mock.calls[3][1]).toEqual(s.landing)
    replica.clear()
    expect(play.mock.calls.at(-1)![4].valid()).toBe(false)
})
it("restaura só o trecho contínuo; descarta atraso, origem inválida e confirmação anterior",()=>{
    const {actor,wire,replica,play}=setup("solar_construct")
    replica.observe(actor,{...wire,origin:{x:Infinity,y:0}},false,0)
    replica.reveal()
    expect(play).not.toHaveBeenCalled()
    replica.observe(actor,wire,true,30)
    replica.reveal()
    replica.confirm(actor,4,320)
    replica.clear()
    replica.confirm(actor,4,0)
    expect(play.mock.calls.map(c=>c[0])).toEqual(["solar_construct-build"])
})
it("aceita só o corpo e o destinatário correspondentes pelo canal genérico",()=>{
    expect(bodyAction("step-seraph","seraph")).toBe(true)
    expect(bodyAction("attack-seraph","seraph","frank")).toBe(true)
    expect(bodyAction("react-seraph","frank","seraph")).toBe(true)
    expect(bodyAction("react-seraph","seraph","frank")).toBe(false)
    expect(bodyAction("attack-seraph","seraph")).toBe(false)
    for(const key of ["wings-warning","temple-walk","gravity-burst","fall-devourer"])
        expect(bodyAction(key,"seraph","seraph")).toBe(false)
})
