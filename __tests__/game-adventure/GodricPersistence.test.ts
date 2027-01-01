import {expect,it,vi} from "vitest"
import {battle} from "../support/godric"
import {pendingCombat,resumeCombat} from "../../src/game/systems/Adventure/Expedition/AdventurePendingCombat"
import {DivineFervor} from "../../src/game/objects/StatusEffect/DivineFervor"
import {FireEmpowerment} from "../../src/game/objects/StatusEffect/FireEmpowerment"
import {fervor,validFervor} from "../../src/game/objects/StatusEffect/FervorState"
import {AdventureAutosave} from "../../src/game/systems/Adventure/Expedition/AdventureAutosave"

it.each(["Divine Fervor","Fire Empowerment"])("keeps the lethal source %s after reload",first=>{
    const live=battle(),m=live.add("melisandre")
    const fire=()=>FireEmpowerment.apply(live.u,m,3000,.5,.2)
    if(first==="Fire Empowerment")fire()
    live.cast()
    DivineFervor.current(live.u)!.update(fervor.prayer)
    let raw=""
    const queue=new AdventureAutosave(()=>{
        raw=JSON.stringify(pendingCombat(live.u,new Map([[m,"mage"]]),0))
    },()=>{})
    queue.request()
    expect(queue.pending).toBe(true)
    if(first==="Divine Fervor")fire()
    expect(queue.flush()).toBe(true)
    const restored=battle(),mage=restored.add("melisandre")
    resumeCombat(restored.u,JSON.parse(raw),new Map([["mage",mage]]))
    function finish({u,enemy}:ReturnType<typeof battle>,caster:typeof m){
        for(const actor of [u,caster])vi.spyOn(actor,"calculateDamage").mockReturnValue({value:10,crit:false})
        enemy.armor=0
        enemy.health=15
        const damage=vi.spyOn(enemy,"takeDamage")
        u.landAttack()
        expect(enemy.health).toBeLessThanOrEqual(0)
        return damage.mock.calls.map(call=>call[5])
    }
    const original=finish(live,m)
    expect(original).toEqual(["Attack",first])
    expect(finish(restored,mage)).toEqual(original)
})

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
