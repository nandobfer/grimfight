import {court} from '../support/serginho'
import {expect,it} from 'vitest'
import {shadowPlacement} from '../../src/game/creature/character/ShadowPlacement'

it('reserves valid cells before new shadows and preserves overflow',()=>{
    const {raise}=court()
    const g={left:0,top:0,cellW:32,cellH:32,cols:3,rows:2,allowedRowStart:1}
    const owner={boardX:48,boardY:48}
    const guard=[raise().data,raise().data,raise().data]
    guard[1].position={row:1,col:0}
    shadowPlacement(g,[owner],owner,guard)
    expect(guard.map(d=>d.position)).toEqual([{row:1,col:2},{row:1,col:0},undefined])
})
