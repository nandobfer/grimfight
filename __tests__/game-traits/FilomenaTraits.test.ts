import {expect,it,vi} from "vitest"
import {nest} from "../support/filomena"
import {DestinyTrait} from "../../src/game/systems/Traits/DestinyTrait"
import {PoisonerTrait} from "../../src/game/systems/Traits/PoisonerTrait"
import {iagoWhirlwindProcChance} from "../../src/game/creature/classes/IagoDice"
import {RODOLFO_OUTCOMES,rodolfoOutcomeChance} from "../../src/game/creature/classes/RodolfoDestiny"

it.each([1,2,3,4,5,6,7,8])("maior tentativa completa de Destiny %i",n=>{
    const {u}=nest(),names=Array.from({length:n},(_,i)=>String(i)),trait=new DestinyTrait(names)
    const units=names.map(name=>Object.assign(Object.create(u),{name}))
    trait.startApplying([...units,units[0]])
    trait.applyModifier(u)
    expect(u.destinyRolls).toBe(n)
    const values=names.flatMap((_,i)=>i===n-1?[3,4]:[4,1])
    const dice=vi.spyOn(Phaser.Math,"Between").mockImplementation(()=>values.shift()!)
    try{
        expect(u.rollDestiny(4,2)).toBe(7)
        expect(dice).toHaveBeenCalledTimes(n*2)
    }finally{dice.mockRestore()}
    trait.cleanup(u)
    expect(u.destinyRolls).toBe(1)
    expect(RODOLFO_OUTCOMES.reduce((p,o)=>p+rodolfoOutcomeChance(o,n),0)).toBeCloseTo(1)
    if(n>1)expect(iagoWhirlwindProcChance(n)).toBeGreaterThan(iagoWhirlwindProcChance(n-1))
})
it("preserva cada etapa de Poisoner",()=>{
    expect([...new PoisonerTrait([]).stages].map(([n,v])=>[n,v.damageMultiplier])).toEqual([[2,.2],[4,.4],[6,.6],[8,.8]])
})
