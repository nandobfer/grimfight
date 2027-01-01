import {expect,it,vi} from 'vitest'
import {duel} from '../support/kirido'
import {installAnimationClock} from '../support/phaserAnimationClock'
import {MonsterRegistry} from '../../src/game/creature/monsters/MonsterRegistry'
import {Guinsoo} from '../../src/game/systems/Items/completed/Guinsoo'
import {Krakenslayer} from '../../src/game/systems/Items/completed/Krakenslayer'
it.each([[true,true],[true,false],[false,true],[false,false]])('two contacts and independent crits %s %s',(first,second)=>{
    const {u,scene,enemy,tick}=duel()
    new Guinsoo(scene).applyModifier(u);new Krakenslayer(scene).applyModifier(u)
    const hit=vi.spyOn(enemy,'takeDamage'),roll=vi.spyOn(u,'tryCrit').mockReturnValueOnce(first).mockReturnValueOnce(second)
    const stats:number[][]=[];u.on('afterAttack',()=>stats.push([u.attackSpeed,u.attackDamage]))
    u.gainMana(100);u.startAttack();tick(5);tick(5);tick(8);tick(8)
    expect(roll).toHaveBeenCalledTimes(2);expect(hit.mock.calls.map(c=>c[3])).toEqual([first,second]);expect(stats).toHaveLength(2)
    for(const i of [0,1])expect(stats[1][i]).toBeGreaterThan(stats[0][i])
})
it('a full bar on Eclipse starts dual wield on the next cycle',()=>{
    const {u,enemy,playAnimation}=duel();u.mana=u.maxMana-u.manaPerAttack;const hit=vi.spyOn(enemy,'takeDamage')
    u.startAttack();playAnimation(u);expect(hit).toHaveBeenCalledOnce();u.startAttack();playAnimation(u);expect(hit).toHaveBeenCalledTimes(3)
})
it('keeps both contacts on the original victim through turns at high speed',()=>{
    const {u,enemy,scene,addEnemy}=duel()
    const other=addEnemy(MonsterRegistry.create('skeleton',scene),0,32)
    const clock=installAnimationClock(u,['up','right','down','left'].map(dir=>({key:`kirido-attacking1-${dir}`,frames:8})))
    u.attackSpeed*=3
    const cycle=1000/u.getAttackingSpeed()
    const hit=vi.spyOn(enemy,'takeDamage'),miss=vi.spyOn(other,'takeDamage')
    u.gainMana(u.maxMana)
    u.startAttack()
    clock.step(cycle*.55)
    expect(hit).toHaveBeenCalledOnce()
    u.target=other
    u.facing='down'
    u.animator.faceCurrentDirection()
    clock.step(cycle*.25)
    expect(hit).toHaveBeenCalledTimes(2)
    u.facing='left'
    u.animator.faceCurrentDirection()
    clock.step(cycle*.25)
    expect(hit).toHaveBeenCalledTimes(2)
    expect(miss).not.toHaveBeenCalled()
    expect(u.attacking).toBe(false)
})
