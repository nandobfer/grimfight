import {it,expect} from 'vitest'
import {court} from '../support/serginho'
import {ItemRegistry} from '../../src/game/systems/Items/ItemRegistry'
import {Slime} from '../../src/game/creature/monsters/Slime'

it('keeps exactly the same Guinsoo stacks after repeated transformations',()=>{
    const run=(transform:boolean)=>{
        const {m,scene,raise}=court()
        m.equipItem(ItemRegistry.create('guinsoo',scene))
        m.refreshStats()
        raise()
        const base=m.attackSpeed
        for(let i=0;i<3;i++){
            if(transform)expect(m.army.form.start(m.army.live)).toBe(true)
            m.emit('afterAttack')
            m.army.form.end()
        }
        expect(m.attackSpeed).toBeGreaterThan(base)
        return m.attackSpeed
    }
    expect(run(true)).toBeCloseTo(run(false),10)
})

it('releases division locks when the splash expires while absorbed',()=>{
    const {m,raise,frame,scene}=court()
    const slime=raise('slime').unit as Slime
    slime.resumeDivision(250)
    expect(slime.isInvulnerable).toBe(true)
    m.castAbility()
    frame(251)
    expect(slime.active).toBe(false)
    scene.combatClock.advance(m.army.form.remaining)
    m.selfUpdate(1)
    expect(slime.active).toBe(true)
    expect(slime.isInvulnerable||slime.attackLocked||slime.moveLocked||slime.manaLocked).toBe(false)
})
it('refuses lethal casts, blocks damage while suspended and expires by combat time',()=>{
    const {m,raise,enemy,scene}=court()
    const s=raise()
    const hp=s.unit.health
    m.gainMana(m.maxMana)
    s.unit.takeDamage(999,enemy,'normal')
    expect(s.unit.health).toBe(hp)
    scene.combatClock.advance(4999)
    m.selfUpdate(1)
    expect(s.absorbed).toBe(true)
    scene.combatClock.advance(1)
    m.selfUpdate(1)
    expect(s.absorbed).toBe(false)
    m.takeDamage(1e6,enemy,'normal')
    m.mana=m.maxMana
    m.startCastingAbility()
    expect(m.mana).toBe(m.maxMana)
    expect(m.army.form.bonus).toBeUndefined()
})
it('holds full mana, absorbs live units once, and restores health and external shield',()=>{
    const {m,raise}=court()
    m.mana=m.maxMana
    m.startCastingAbility()
    expect(m.mana).toBe(m.maxMana)
    const s=raise()
    s.unit.health=12
    const ad=m.attackDamage
    m.shield=8
    m.startCastingAbility()
    expect(m.attackDamage).toBeCloseTo(ad+.2*s.unit.attackDamage)
    expect(s.unit.active).toBe(false)
    expect(m.army.limit).toBe(1)
    expect(raise().unit.active).toBe(true)
    m.army.form.end()
    expect(m.shield).toBe(8)
    expect(s.unit.health).toBe(12)
    expect(s.unit.active).toBe(true)
    expect(m.attackDamage).toBe(ad)
})
