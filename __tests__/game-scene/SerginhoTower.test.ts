import {court} from '../support/serginho'
import {expect,it} from 'vitest'
import {duration} from '../../src/game/creature/classes/serginho/ShadowRules'

it.each([false,true])('casts between consecutive attacks without new kills (previous guard: %s)',guard=>{
    const {m,scene,enemy,raise,playAnimation,lastPlay,roll}=court()
    const id=guard?raise().data.id:undefined
    m.army.finish()
    scene.state='idle'
    Object.assign(scene.grid,{geometry:()=>({left:0,top:0,cellW:32,cellH:32,cols:3,rows:2,allowedRowStart:1})})
    m.boardX=48;m.boardY=48
    scene.playerTeam.reset()
    m.army.deploy(true)
    scene.state='fighting'
    const s=id?m.army.field.get(id):undefined
    if(guard)expect(s?.unit.active).toBe(true)
    m.teleportTo(0,0)
    m.target=enemy
    let casts=0
    m.on('cast',()=>casts++)
    m.mana=m.maxMana-m.manaPerAttack
    m.update(0,0)
    expect(m.attacking).toBe(true)
    playAnimation(m)
    expect(m.mana).toBe(m.maxMana)
    expect(casts).toBe(0)
    m.update(1,0)
    expect(casts).toBe(1)
    expect(m.mana).toBe(0)
    expect(lastPlay(m)).toContain('casting')
    expect(m.army.live).toHaveLength(0)
    expect(m.army.field.size).toBe(Number(guard))
    if(s)expect(s.absorbed).toBe(true)
    const clip=lastPlay(m)
    m.target=undefined
    m.update(2,0)
    expect(lastPlay(m)).toBe(clip)
    expect(roll).toHaveBeenCalledTimes(Number(guard))
    playAnimation(m)
    scene.combatClock.advance(duration)
    m.update(duration,0)
    expect(m.army.form.bonus).toBeUndefined()
    if(s)expect(m.army.live).toEqual([s])
})
it('keeps mana through preparation and never starts a cast from a lethal hit',()=>{
    const {m,scene,enemy}=court()
    scene.state='idle'
    m.gainMana(m.maxMana)
    expect(m.mana).toBe(m.maxMana)
    expect(m.army.form.occurrence).toBe(0)
    scene.state='fighting'
    m.mana=m.maxMana-m.manaOnHit
    m.takeDamage(1e6,enemy,'normal')
    expect(m.active).toBe(false)
    expect(m.castAbility()).toBe(false)
    expect(m.casting).toBe(false)
    expect(m.army.form.occurrence).toBe(0)
})

it('records the last kill before the team is reset',()=>{
    const {m,enemy}=court()
    enemy.takeDamage(1e7,m,'normal')
    expect(m.army.candidates).toHaveLength(1)
    m.army.finish()
    expect(m.army.guard).toHaveLength(1)
    expect(m.army.field.size).toBe(0)
})
