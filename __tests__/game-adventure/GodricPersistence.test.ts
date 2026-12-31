import {expect,it} from "vitest"
import {battle} from "../support/godric"
import {pendingCombat,resumeCombat} from "../../src/game/systems/Adventure/Expedition/AdventurePendingCombat"
import {DivineFervor} from "../../src/game/objects/StatusEffect/DivineFervor"
import {FireEmpowerment} from "../../src/game/objects/StatusEffect/FireEmpowerment"
import {validFervor} from "../../src/game/objects/StatusEffect/FervorState"
import {AdventureAutosave} from "../../src/game/systems/Adventure/Expedition/AdventureAutosave"

it.each([120,1050])("resumes the remaining phase with fire, without replaying the cast at %i",elapsed=>{
    const a=battle(),m=a.add("melisandre")
    FireEmpowerment.apply(a.u,m,3000,.5,.2)
    a.cast()
    const status=DivineFervor.current(a.u)!
    let raw=""
    const capture=()=>JSON.stringify(pendingCombat(a.u,new Map([[m,"fire"]]),elapsed))
    const stale=capture()
    const queue=new AdventureAutosave(()=>{raw=capture()},()=>{})
    queue.request()
    expect(queue.pending).toBe(true)
    status.update(elapsed)
    expect(queue.flush()).toBe(true)
    expect(JSON.parse(stale).fervor).not.toEqual(status.snapshot())
    const b=battle()
    resumeCombat(b.u,JSON.parse(raw),new Map([["fire",b.add("melisandre")]]))
    expect(DivineFervor.current(b.u)!.snapshot()).toEqual(status.snapshot())
    expect(b.u.attackSpeed).toBeCloseTo(a.u.attackSpeed)
    expect(b.u.casting).toBe(a.u.casting)
    expect(b.emit).not.toHaveBeenCalled()
})
it("loads legacy actions without creating an enchantment",()=>{
    const {u,emit}=battle()
    const old=JSON.parse(JSON.stringify(pendingCombat(u,new Map(),0)))
    expect(old).not.toHaveProperty("fervor")
    resumeCombat(u,old,new Map())
    expect(DivineFervor.current(u)).toBeUndefined()
    expect(emit).not.toHaveBeenCalled()
})
it("rejects expired, nonfinite and overlong phases",()=>{
    for(const remaining of [0,-1,Infinity,NaN,5000])expect(validFervor({phase:"active",remaining})).toBe(false)
    expect(validFervor({phase:"prayer",remaining:351})).toBe(false)
})
