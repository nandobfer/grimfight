import {it,expect} from 'vitest'
import {quality,chances,capacity} from '../../src/game/creature/classes/serginho/ShadowRules'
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
