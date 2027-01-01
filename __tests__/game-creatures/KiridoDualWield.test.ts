import {expect,it,vi} from 'vitest'
import {duel} from '../support/kirido'
it('reveals Eclipse when Aurora expires one frame before contact',()=>{
    const {scene,u,enemy,tick}=duel()
    u.restoreDual(1)
    u.startAttack()
    tick(4)
    const sprites=vi.spyOn(scene.add,'sprite')
    scene.combatClock.advance(1)
    u.selfUpdate(0)
    const pose=sprites.mock.results.at(-1)!.value
    // The arena's sprite proxy doesn't retain writes on nested animation state.
    Object.assign(pose,{anims:{timeScale:1}})
    expect(u.remaining).toBe(0)
    expect(u.alpha).toBe(0)
    const hit=vi.spyOn(enemy,'takeDamage')
    tick(5)
    expect(u.alpha).toBe(1)
    expect(pose.visible).toBe(false)
    expect(pose.active).toBe(true)
    expect(pose.anims.timeScale).toBe(0)
    scene.events.emit('render')
    expect(pose.visible).toBe(true)
    expect(pose.anims.timeScale).toBe(1)
    expect(u.alpha).toBe(0)
    pose.emit('animationcomplete')
    expect(pose.active).toBe(false)
    expect(u.alpha).toBe(1)
    expect(u.remaining).toBe(0)
    const mana=u.mana
    u.gainMana(1)
    expect(u.mana).toBe(mana+1)
    expect(hit).toHaveBeenCalledOnce()
    tick(7)
    expect(hit).toHaveBeenCalledOnce()
})
it('does not grant starting mana again on combat refresh or extend the stance',()=>{
    const {u,scene}=duel()
    u.gainMana(u.maxMana)
    scene.combatClock.advance(400)
    const remaining=u.remaining
    u.refreshStats()
    expect(u.remaining).toBe(remaining)
    expect(u.mana).toBe(0)
    expect(u.castAbility()).toBe(false)
    u.emit('disengaged')
    expect(u.remaining).toBe(0)
    u.gainMana(7)
    u.refreshStats()
    expect(u.mana).toBe(7)
})
it('suspends mana for five combat seconds and invalidates a pending second blade',()=>{
    const {u,scene,tick,enemy}=duel();expect(u.mana).toBe(20)
    u.gainMana(100);u.regenMana(1000);u.gainMana(50);expect(u.mana).toBe(0)
    const hits=vi.spyOn(enemy,'takeDamage');u.startAttack();tick(5)
    scene.combatClock.setSpeed(2);scene.combatClock.advance(2499);expect(u.remaining).toBe(2)
    scene.combatClock.advance(1);u.selfUpdate(0);tick(7);expect(hits).toHaveBeenCalledOnce();u.gainMana(1);expect(u.mana).toBe(1)
})
it.each(['death','frozen','idle','lost','far','immune','untargetable'])('interrupts Aurora: %s',reason=>{
    const {u,enemy,tick,scene}=duel();u.gainMana(100);u.startAttack();tick(5)
    const hit=vi.spyOn(enemy,'takeDamage')
    if(reason==='death')u.die()
    if(reason==='idle')scene.events.emit('gamestate','idle')
    if(reason==='lost')enemy.health=0
    if(reason==='far')enemy.x+=900
    if(reason==='immune')enemy.revivalProtectionUntil=100
    if(reason==='untargetable')enemy.canBeTargeted=false
    if(reason==='frozen')u.frozen=true
    tick(7);expect(hit).not.toHaveBeenCalled();u.reset();expect(u.remaining).toBe(0);expect(u.mana).toBe(20)
})
