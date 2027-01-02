import {it,expect} from 'vitest'
import {quality,chances,capacity,grants,contribution} from '../../src/game/creature/classes/serginho/ShadowRules'
it.each([0,1,2,5])('counts the owner once alongside %i physical shadows',n=>{
    const source={attackDamage:30,abilityPower:55,maxHealth:200}
    const b=grants(source,Array(n).fill(source))
    expect(b.ad).toBeCloseTo((1+n)*source.attackDamage*contribution.ad)
    expect(b.ap).toBeCloseTo((1+n)*source.abilityPower*contribution.ap)
    expect(b.shield).toBeCloseTo((1+n)*source.maxHealth*contribution.shield)
    expect(b.speed).toBeCloseTo((1+n)*contribution.speed)
})
it('classifies every boundary and requires a natural twenty for bosses',()=>{
    expect([1,12,13,16,17,19,20].map(n=>quality(n))).toEqual([undefined,undefined,'Comum','Comum','Elite','Elite','Soberana'])
    for(let i=1;i<=20;i++)expect(quality(i,true)).toBe(i===20?'Soberana':undefined)
})
it('uses the complete highest-die distribution',()=>{
    for(let n=1;n<=6;n++){
        const p=chances(n)
        expect(p.success).toBeCloseTo(p.Comum+p.Elite+p.Soberana)
        expect(p.success).toBeCloseTo(1-.6**n)
    }
    expect(chances(6).Soberana).toBeCloseTo(.2649,4)
    expect(capacity(50000,50)).toBe(1000)
    expect(capacity(199,100)).toBe(1)
})
