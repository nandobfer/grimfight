import {it,expect,vi} from "vitest"
import {WoodlandBind} from "../../src/game/objects/StatusEffect/WoodlandBind"
import {bindingByTarget} from "../../src/game/systems/Audio/FrostForestAudio"

vi.mock("../../src/game/fx/FxSprite",()=>({FxSprite:class {cleanup(){}}}))
vi.mock("../../src/game/systems/Adventure/AdventureSpeciesAbility",()=>({speciesBind:vi.fn()}))
vi.mock("../../src/game/objects/StatusEffect/Freeze",()=>({Freeze:class {}}))
it.each(["root","web"] as const)("%s: remoção, restauração e expiração",kind=>{
    const audioDirector={layer:vi.fn(),stopPersistent:vi.fn(),emit:vi.fn()}
    const target={scene:{audioDirector},active:true,visible:true,health:10,statusEffects:new Set(),
        on:vi.fn(),once:vi.fn(),off:vi.fn(),conditions:{apply:()=>true,release:()=>({value:false})}} as never
    const start=(restored=false)=>{
        const effect=new WoodlandBind(target,target,kind,100,restored)
        effect.start()
        return effect
    }
    const a=start()
    const id=bindingByTarget.get(target)!.id
    a.cancel()
    expect(audioDirector.stopPersistent).toHaveBeenCalledWith(`bind:${id}`)
    expect(audioDirector.layer.mock.calls[0][5]()).toBe(false)
    start(true).update(100)
    expect(audioDirector.emit.mock.calls.map(c=>c[0])).toEqual([kind,"fade"])
    expect(bindingByTarget.has(target)).toBe(false)
    const dying=start()
    Object.assign(target,{health:0})
    dying.expire()
    expect(audioDirector.emit.mock.calls.map(c=>c[0])).toEqual([kind,"fade",kind])
    expect(audioDirector.stopPersistent).toHaveBeenCalledTimes(3)
})
