import {duel} from './kirido'
import {vi} from 'vitest'
import {Serginho} from '../../src/game/creature/classes/Serginho'
import {MonsterRegistry} from '../../src/game/creature/monsters/MonsterRegistry'

export function court(){
    const arena=duel()
    const m=arena.addPlayer(new Serginho(arena.scene,'monarch'))
    const roll=vi.spyOn(m,'rollDestiny').mockReturnValue(20)
    const foe=(name='skeleton')=>arena.addEnemy(MonsterRegistry.create(name,arena.scene),30,30)
    const raise=(name='skeleton')=>{
        const v=foe(name)
        v.takeDamage(1e6,m,'normal',false,true,'basic')
        return m.army.live.at(-1)!
    }
    return {...arena,m,roll,foe,raise}
}
