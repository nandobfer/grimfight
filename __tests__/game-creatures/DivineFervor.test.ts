import {expect,it,vi} from "vitest"
import {battle} from "../support/godric"
import {DivineFervor} from "../../src/game/objects/StatusEffect/DivineFervor"
import {FireEmpowerment} from "../../src/game/objects/StatusEffect/FireEmpowerment"
import {fervor} from "../../src/game/objects/StatusEffect/FervorState"

it.each([[true,true],[true,false],[false,true],[false,false]])("fire first %s, expire fire first %s",(first,remove)=>{
    const {u,cast,enemy,add}=battle(),m=add("melisandre")
    const fire=new FireEmpowerment(u,m,3000,.5,.2),base=u.attackSpeed
    if(first)fire.start()
    cast()
    const holy=DivineFervor.current(u)!
    holy.update(fervor.prayer)
    if(!first)fire.start()
    expect(u.attackSpeed).toBeCloseTo(base*2.1)
    expect(DivineFervor.current(m)).toBeUndefined()
    holy.update(300)
    cast()
    holy.update(fervor.prayer)
    expect(u.attackSpeed).toBeCloseTo(base*2.1)
    const strike=vi.spyOn(enemy,"takeDamage")
    vi.spyOn(u,"calculateDamage").mockImplementation(value=>({value,crit:false}))
    vi.spyOn(m,"calculateDamage").mockImplementation(value=>({value,crit:false}))
    for(const ap of [150,250]){
        u.addStatValue("abilityPower",ap-u.abilityPower)
        m.addStatValue("abilityPower",ap*2-m.abilityPower)
        const before=enemy.health
        u.landAttack()
        expect(strike.mock.calls.map(c=>c[2]).sort()).toEqual(["fire","holy","normal"])
        expect(strike.mock.calls.find(c=>c[2]==="holy")?.[0]).toBe(ap)
        expect(strike.mock.calls.find(c=>c[2]==="fire")?.[0]).toBe(m.abilityPower*.2)
        expect(enemy.health).toBeLessThan(before)
        strike.mockClear()
    }
    ;(remove?fire:holy).expire()
    expect(u.attackSpeed).toBeCloseTo(base*(remove?1.6:1.5))
    ;(remove?holy:fire).expire()
    expect(u.attackSpeed).toBeCloseTo(base)
})

it("uses only combat time and rejects dead or protected targets",()=>{
    const {u,enemy,cast}=battle(),base=u.attackSpeed
    cast()
    const status=DivineFervor.current(u)!
    status.update(0)
    expect(u.attackSpeed).toBe(base)
    status.update(fervor.prayer+100)
    expect(status.snapshot()).toEqual({phase:"active",remaining:3900})
    const hit=vi.spyOn(enemy,"takeDamage")
    enemy.health=0
    u.emit("afterAttack",enemy)
    enemy.health=500
    vi.spyOn(enemy,"isInvulnerable","get").mockReturnValue(true)
    u.emit("afterAttack",enemy)
    expect(hit).not.toHaveBeenCalled()
    status.update(3900)
    expect(u.attackSpeed).toBeCloseTo(base)
    expect(status.isActive).toBe(false)
})
