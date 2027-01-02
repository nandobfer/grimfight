import {court} from '../support/serginho'
import {expect,it} from 'vitest'
import {Necromancer} from '../../src/game/creature/classes/Necromancer'
import {duration} from '../../src/game/creature/classes/serginho/ShadowRules'

it('re-evaluates speed on return and leaves ordinary summons alone',()=>{
    const {m,raise,enemy,scene,addPlayer,playAnimation}=court()
    const z=addPlayer(new Necromancer(scene,'z'))
    z.castAbility()
    const skeleton=scene.playerTeam.minions.getChildren().find(a=>a.master===z)!
    const u=raise().unit
    m.gainMana(m.maxMana)
    playAnimation(m)
    expect(u.body.enable).toBe(false)
    m.speed=u.speed+70
    scene.combatClock.advance(duration)
    m.selfUpdate(0)
    expect(u.body.enable).toBe(true)
    expect(u.movementSpeed).toBe(m.speed)
    expect(enemy.movementSpeed).toBe(enemy.speed)
    expect(skeleton.movementSpeed).toBe(skeleton.speed)
    expect(skeleton.speed).toBeGreaterThan(z.baseSpeed)
})

it('follows the current owner speed without changing species stats or bypassing controls',()=>{
    const {m,raise,enemy}=court()
    const u=raise().unit,original=u.speed
    const walk=()=>{
        u.target=enemy
        u.moveToTarget()
        return Math.hypot(u.body.velocity.x,u.body.velocity.y)
    }
    m.speed=original+50
    expect(walk()).toBeCloseTo(m.speed)
    m.speed+=30
    expect(walk()).toBeCloseTo(m.speed)
    u.webbed=true
    enemy.webbed=true
    expect(walk()).toBeCloseTo(m.speed*enemy.movementSpeed/enemy.speed)
    u.rooted=true
    expect(walk()).toBe(0)
    u.rooted=u.webbed=false
    m.speed=original/2
    expect(walk()).toBeCloseTo(original)
    expect(u.speed).toBe(original)
})
