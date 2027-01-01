import {expect,it,vi} from "vitest"
import {battle} from "../support/godric"
import {DivineFervor} from "../../src/game/objects/StatusEffect/DivineFervor"
import {fervor} from "../../src/game/objects/StatusEffect/FervorState"

it("finishes the physical strike before praying, spends full mana once, repeats through regen",()=>{
    const {u,enemy,playAnimation,cast,emit}=battle()
    expect(u.getAbilityDescription()).toContain(`${u.abilityPower} (100% AP)`)
    expect(u.attackRange).toBe(1)
    const bars:number[]=[],spent:number[]=[]
    const start=u.startCastingAbility.bind(u)
    vi.spyOn(u,"startCastingAbility").mockImplementation(()=>{bars.push(u.mana);start()})
    u.on("cast",()=>spent.push(u.mana))
    const damage=vi.spyOn(enemy,"takeDamage")
    u.regenMana((u.maxMana-u.manaPerAttack)*1000/u.manaPerSecond)
    expect(bars).toEqual([])
    u.startAttack()
    playAnimation(u)
    expect(damage).toHaveBeenCalledOnce()
    expect(u.mana).toBe(u.maxMana)
    u.startAttack()
    expect(u.casting).toBe(true)
    expect(spent).toEqual([0])
    const effect=DivineFervor.current(u)!
    effect.update(fervor.prayer)
    expect(u.casting).toBe(false)
    cast()
    expect(bars.every(v=>v===u.maxMana)).toBe(true)
    expect(spent).toEqual([0,0])
    expect(emit.mock.calls.filter(([key])=>key==="divineFervor")).toHaveLength(2)
})
