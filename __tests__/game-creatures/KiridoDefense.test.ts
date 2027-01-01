import {expect,it,vi} from 'vitest'
import {duel} from '../support/kirido'
import {MonsterRegistry} from '../../src/game/creature/monsters/MonsterRegistry'
it.each([true,false])('dodge preserves contact charges and shield, ranged=%s',ranged=>{
    const a=duel(),{u}=a,enemy=ranged?a.addEnemy(MonsterRegistry.create('skeleton_archer',a.scene),32,0):a.enemy
    enemy.target=u
    const bonus=vi.fn(()=>1),hit=vi.fn(),defense=vi.spyOn(u,'rollDestiny').mockReturnValue(10)
    enemy.pendingAttackBonuses.set('armed',bonus);enemy.on('afterAttack',hit);u.on('basic-attack-taken',hit)
    u.shield=20;const mana=u.mana
    enemy.landAttack();if(ranged){expect(defense).not.toHaveBeenCalled();a.resolveProjectiles()}
    expect(defense).toHaveBeenCalledOnce();expect(hit).not.toHaveBeenCalled();expect(bonus).not.toHaveBeenCalled()
    expect(enemy.pendingAttackBonuses.size).toBe(1);expect(u.mana).toBe(mana);expect(u.shield).toBe(20)
})
it('parries before armor and shield; secondary and area damage bypass the rolls',()=>{
    const {enemy,u}=duel();u.armor=20;u.shield=15
    vi.spyOn(enemy,'calculateDamage').mockReturnValue({value:100,crit:true})
    const roll=vi.spyOn(u,'rollDestiny').mockReturnValueOnce(9).mockReturnValueOnce(3)
    enemy.onAttackLand('cold',u);expect(u.shield).toBe(0);expect(u.health).toBeCloseTo(u.maxHealth-41)
    u.takeDamage(1,enemy,'fire');u.takeDamage(2,enemy,'poison',false,false,'Dot');u.takeDamage(3,enemy,'normal',false,true,'Area','basic-attack')
    expect(roll).toHaveBeenCalledTimes(2)
})
