import {it,expect} from 'vitest'
import './partyTraitsSupport'
import { recruitable, draw, candidates } from '../../src/game/systems/Adventure/Party/AdventureRecruitment'
import { memberships } from '../../src/game/systems/Adventure/Party/AdventureTraits'
import { pilots } from '../../src/game/systems/Adventure/AdventureTypes'

it('cada herói sai numa oferta real por afinidade com um humano',()=>{
    const seen = new Set<string>()
    for(const hero of recruitable){
        const eligible = candidates([hero],memberships)
        for(let seed=0;seed<200;seed++){
            const offer=draw({theme:'dragons-lair',floor:1,seed,size:'small'},[hero],[],memberships)
            if(offer && offer!==hero && eligible.some(e=>e.name===offer)) seen.add(offer)
        }
    }
    expect(new Set(recruitable)).toEqual(new Set(pilots))
    expect(seen.has("remulo")).toBe(true)
    expect(seen.has("filomena")).toBe(true)
    expect(seen.has("serginho")).toBe(true)
    expect(recruitable).toContain("kirido")
    expect(seen.has("luna")).toBe(true)
    expect(seen.has("abel")).toBe(true)
    expect(seen.has("silvano")).toBe(true)
    expect(seen.has("uriel")).toBe(true)
    expect(seen.has("godric")).toBe(true)
    expect(seen.has("cassio")).toBe(true)
    expect(seen).toEqual(new Set(recruitable))
})
