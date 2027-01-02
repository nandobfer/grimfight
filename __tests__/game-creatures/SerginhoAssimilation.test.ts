import {it,expect,vi} from 'vitest'
import {court} from '../support/serginho'
import {ItemRegistry} from '../../src/game/systems/Items/ItemRegistry'
import {Slime} from '../../src/game/creature/monsters/Slime'
import {contribution,duration} from '../../src/game/creature/classes/serginho/ShadowRules'
import {Serginho} from '../../src/game/creature/classes/Serginho'

it('counts only living guards and candidates of this owner across a stat rebuild',()=>{
    const {m,raise,enemy,scene,addPlayer,playAnimation}=court()
    const other=addPlayer(new Serginho(scene,'second'))
    const guard=raise()
    m.army.select()
    const foreign=other.army.create(structuredClone(guard.data),other)
    const candidate=raise('slime')
    const dead=raise()
    dead.unit.takeDamage(1e6,enemy,'normal')
    const speed=m.attackSpeed
    m.gainMana(m.maxMana)
    expect(m.army.view().absorbed).toBe(2)
    expect(guard.absorbed&&candidate.absorbed).toBe(true)
    expect(foreign.unit.active).toBe(true)
    expect(dead.absorbed).toBe(false)
    m.loseShield(1)
    const before=[m.attackDamage,m.abilityPower,m.shield]
    m.refreshStats()
    expect(m.mana).toBe(0)
    expect([m.attackDamage,m.abilityPower,m.shield]).toEqual(before)
    expect(m.attackSpeed).toBeCloseTo(speed*(1+3*contribution.speed))
    playAnimation(m)
    scene.combatClock.advance(duration)
    m.selfUpdate(0)
    expect(m.army.live).toEqual([guard,candidate])
    expect(dead.unit.active).toBe(false)
})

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
    vi.stubGlobal('localStorage',{getItem:()=>null,setItem:vi.fn(),removeItem:vi.fn()})
    try{
        expect(run(true)).toBeCloseTo(run(false),10)
    }finally{
        vi.unstubAllGlobals()
    }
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
    scene.combatClock.advance(duration-1)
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
it('uses current owner subtotals once, respects locks and repeats without stacking',()=>{
    const {m,scene,playAnimation,roll}=court()
    m.attributes.damage.set({},{flat:10,percent:50})
    m.attributes.power.set('gear',{flat:7,percent:60})
    const ad=m.attackDamage,ap=m.abilityPower,speed=m.attackSpeed,limit=m.army.limit
    m.shield=m.shieldLimit-1
    m.mana=m.maxMana
    m.frozen=true
    m.selfUpdate(0)
    m.frozen=false
    m.manaLocked=true
    m.selfUpdate(0)
    expect(m.army.form.bonus).toBeUndefined()
    m.manaLocked=false
    m.selfUpdate(0)
    for(let i=1;i<=2;i++){
        expect(m.army.form.occurrence).toBe(i)
        expect(m.army.view()).toMatchObject({count:0,absorbed:0,assimilation:'Assimilação: Sombra própria',units:[]})
        expect(m.attackDamage).toBeCloseTo(ad*(1+contribution.ad))
        expect(m.abilityPower).toBeCloseTo(ap*(1+contribution.ap))
        expect(m.attackSpeed).toBeCloseTo(speed*(1+contribution.speed))
        expect(m.army.limit).toBe(limit)
        expect(m.shield).toBe(m.shieldLimit)
        playAnimation(m)
        m.gainMana(m.maxMana)
        expect(m.mana).toBe(0)
        scene.combatClock.advance(duration-1)
        m.selfUpdate(0)
        expect(m.army.form.occurrence).toBe(i)
        scene.combatClock.advance(1)
        m.selfUpdate(1)
        expect(m.mana).toBe(0)
        expect(m.army.form.bonus).toBeUndefined()
        if(i===1)m.gainMana(m.maxMana)
    }
    expect(m.shield).toBe(m.shieldLimit-1)
    expect(m.attackDamage).toBeCloseTo(ad)
    expect(m.abilityPower).toBeCloseTo(ap)
    expect(m.attackSpeed).toBeCloseTo(speed)
    expect(roll).not.toHaveBeenCalled()
})
it('discards attack, contact and Manazane mana through the expiry frame',()=>{
    const {m,enemy,scene,playAnimation}=court()
    m.equipment.attach(ItemRegistry.create('manazane',scene))
    const initial=m.mana
    m.refreshStats()
    const regen=m.manaPerSecond
    m.gainMana(m.maxMana)
    playAnimation(m)
    expect(m.manaPerSecond).toBeGreaterThan(regen)
    m.selfUpdate(0)
    expect(m.army.form.remaining).toBe(duration)
    m.onHit(enemy)
    enemy.onHit(m)
    expect(m.mana).toBe(0)
    scene.combatClock.setSpeed(2)
    m.selfUpdate(scene.combatClock.advance((duration-1)/2))
    expect(m.mana).toBe(0)
    expect(m.army.form.remaining).toBe(1)
    m.selfUpdate(scene.combatClock.advance(1))
    expect(m.army.form.bonus).toBeUndefined()
    expect(m.mana).toBe(0)
    m.onHit(enemy)
    expect(m.mana).toBe(m.manaPerAttack)
    m.gainMana(m.maxMana)
    playAnimation(m)
    m.manaLocked=true
    scene.combatClock.advance(duration)
    m.selfUpdate(1)
    m.gainMana(m.maxMana)
    expect(m.mana).toBe(0)
    expect(m.manaLocked).toBe(true)
    m.manaLocked=false
    m.regenMana(100)
    expect(m.mana).toBeGreaterThan(0)
    scene.state='idle'
    scene.playerTeam.reset()
    expect(m.mana).toBe(initial)
})
it('restores each combat position and absolute life once per cast, even after a rebuild',()=>{
    const {m,raise,playAnimation,scene}=court()
    const a=raise().unit
    m.army.select()
    const b=raise().unit
    const c=raise().unit
    const reset=vi.fn()
    a.body.reset=reset
    for(const x of [80,130]){
        a.teleportTo(x,60)
        a.health=x/10
        b.teleportTo(220,140)
        b.health=1
        c.teleportTo(210,110)
        m.gainMana(m.maxMana)
        playAnimation(m)
        m.teleportTo(420,320)
        a.setPosition(0,0)
        a.health=a.maxHealth
        a.frozen=true
        b.heal(50)
        expect(b.health).toBe(1)
        reset.mockClear()
        scene.combatClock.advance(duration)
        m.selfUpdate(1)
        m.army.form.end()
        expect([a.x,a.y,a.health]).toEqual([x,60,x/10])
        expect(reset).toHaveBeenCalledExactlyOnceWith(x,60)
        expect(a.frozen).toBe(true)
        a.frozen=false
        expect([b.x,b.y,b.health]).toEqual([220,140,1])
        expect([c.x,c.y,c.health]).toEqual([210,110,c.maxHealth])
        expect(m.army.live.map(s=>s.unit)).toEqual([a,b,c])
    }
})
it('absorbs live units once, and restores health and external shield',()=>{
    const {m,raise}=court()
    const s=raise()
    s.unit.health=12
    const ad=m.attackDamage
    m.shield=8
    m.gainMana(m.maxMana)
    expect(m.attackDamage).toBeCloseTo(ad+contribution.ad*(ad+s.unit.attackDamage))
    expect(m.shield).toBeCloseTo(8+contribution.shield*(m.maxHealth+s.unit.maxHealth))
    expect(m.army.view().assimilation).toBe('Assimilação: Sombra própria + 1 sombra')
    expect(s.unit.active).toBe(false)
    expect(m.army.limit).toBe(1)
    expect(raise().unit.active).toBe(true)
    m.army.form.end()
    expect(m.shield).toBe(8)
    expect(s.unit.health).toBe(12)
    expect(s.unit.active).toBe(true)
    expect(m.attackDamage).toBe(ad)
})

it('projects only blocked returns and retries an impossible placement without losing the guard',()=>{
    const {m,scene,raise}=court()
    const s=raise()
    m.army.select()
    const u=s.unit
    u.setScale(1)
    Object.assign(u,{originX:.5,originY:.5,width:20,height:20})
    Object.assign(u.body,{sourceWidth:20,sourceHeight:20,offset:{x:0,y:0}})
    const wall={left:80,right:140,top:50,bottom:170}
    const bounds={left:0,top:0,right:400,bottom:400}
    u.teleportTo(82,100)
    m.gainMana(m.maxMana)
    Object.assign(scene,{arenaBounds:bounds,walls:{getChildren:()=>[{body:wall}]}})
    u.maxHealth/=2
    m.army.form.end()
    expect([u.x,u.y,u.health]).toEqual([70,100,u.maxHealth])
    s.suspend()
    bounds.right=1
    s.returnToField()
    expect(s.absorbed).toBe(true)
    expect(u.scene).toBe(scene)
    bounds.right=400
    scene.events.emit('preupdate')
    expect(s.absorbed).toBe(false)
    expect([u.x,u.y,u.active]).toEqual([70,100,true])
    s.suspend()
    bounds.right=1
    s.returnToField()
    m.army.clear()
    scene.events.emit('preupdate')
    expect(s.suspension).toBeUndefined()
    expect(u.active).toBe(false)
})
