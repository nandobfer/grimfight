import {court} from '../support/serginho'
import {expect,it} from 'vitest'
import {selectGuard} from '../../src/game/creature/classes/serginho/RoyalGuard'

it('ranks strength before rarity and preserves existing members and cells on ties',()=>{
    const {raise}=court()
    const a=raise().data,b=raise().data
    a.position={row:4,col:1}
    expect(selectGuard([a],[b],1)).toEqual([a])
    b.quality='Elite'
    b.strength=a.strength+1
    expect(selectGuard([a],[b],1)).toEqual([b])
    expect(b.position).toEqual(a.position)
    expect(selectGuard([a],[b],0)).toEqual([])
})
